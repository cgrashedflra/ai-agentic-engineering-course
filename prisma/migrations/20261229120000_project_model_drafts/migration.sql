-- Drop checks that name the old shape
ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_target_group_check";
ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_framing_pair_check";
ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_manual_image_check";

-- Backfill required titles from the image file name or the site host name, capped to 120 characters
UPDATE "ShareLink" SET "title" = CASE
    WHEN "title" IS NOT NULL AND length(btrim("title", E' \t\n\r\f\v')) > 0 THEN left(btrim("title", E' \t\n\r\f\v'), 120)
    WHEN "targetKind" = 'IMAGE' THEN left(COALESCE(NULLIF(btrim("imageFileName", E' \t\n\r\f\v'), ''), 'Untitled project'), 120)
    ELSE left(COALESCE(
        NULLIF(
            regexp_replace(
                split_part(split_part(regexp_replace("targetUrl", '^https?://', '', 'i'), '/', 1), ':', 1),
                '^www\.',
                '',
                'i'
            ),
            ''
        ),
        'Untitled project'
    ), 120)
END;

-- Fold manual image facts into the one image group on those rows.
-- Manual facts never stored a file size, so folded rows carry size 0 until a later cleanup decides otherwise.
UPDATE "ShareLink" SET
    "imageStorageKey" = "manualImageStorageKey",
    "imageFileName" = split_part("manualImageStorageKey", '/', 3),
    "imageContentType" = "manualImageContentType",
    "imageSizeBytes" = 0,
    "imageWidth" = "manualImageWidth",
    "imageHeight" = "manualImageHeight",
    "framingAllowed" = NULL,
    "framingCheckedAt" = NULL
WHERE "manualImageStorageKey" IS NOT NULL;

-- Add status and reason columns. Every existing row already has a public token, so every existing row is published.
CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'PUBLISHED');
CREATE TYPE "FramingReason" AS ENUM ('FRAMING_REFUSED', 'HTTP_ERROR', 'TIMED_OUT', 'UNREACHABLE', 'BLOCKED_ADDRESS', 'TOO_MANY_REDIRECTS');

ALTER TABLE "ShareLink"
    ADD COLUMN "status" "ProjectStatus" NOT NULL DEFAULT 'PUBLISHED',
    ADD COLUMN "framingReason" "FramingReason";

-- Drafts hold no token hash and every title is now stored text
ALTER TABLE "ShareLink" ALTER COLUMN "tokenHash" DROP NOT NULL;
ALTER TABLE "ShareLink" ALTER COLUMN "title" SET NOT NULL;
ALTER TABLE "ShareLink" DROP CONSTRAINT "ShareLink_title_check";
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_title_check" CHECK (
    char_length(btrim("title", E' \t\n\r\f\v')) BETWEEN 1 AND 120
);

-- Rename the comment pointer and rebuild the reply parent trigger on the new name
ALTER TABLE "Comment" RENAME COLUMN "shareLinkId" TO "projectId";
DROP TRIGGER "Comment_parent_check_trigger" ON "Comment";

CREATE OR REPLACE FUNCTION "Comment_parent_check"() RETURNS trigger AS $$
DECLARE
    parent_row "Comment"%ROWTYPE;
BEGIN
    IF NEW."parentId" IS NOT NULL THEN
        IF NEW."parentId" = NEW."id" THEN
            RAISE EXCEPTION 'a comment cannot be its own parent' USING ERRCODE = '23514';
        END IF;
        SELECT * INTO parent_row FROM "Comment" WHERE "id" = NEW."parentId";
        IF NOT FOUND THEN
            RAISE EXCEPTION 'reply parent does not exist' USING ERRCODE = '23514';
        END IF;
        IF parent_row."parentId" IS NOT NULL THEN
            RAISE EXCEPTION 'reply parent must be a pin root' USING ERRCODE = '23514';
        END IF;
        IF parent_row."projectId" <> NEW."projectId" THEN
            RAISE EXCEPTION 'reply parent must be on the same project' USING ERRCODE = '23514';
        END IF;
    END IF;
    IF TG_OP = 'UPDATE' AND EXISTS (SELECT 1 FROM "Comment" AS child WHERE child."parentId" = NEW."id") THEN
        IF NEW."parentId" IS NOT NULL THEN
            RAISE EXCEPTION 'a pin root with replies cannot become a reply' USING ERRCODE = '23514';
        END IF;
        IF NEW."projectId" <> OLD."projectId" THEN
            RAISE EXCEPTION 'a pin root with replies cannot move to another project' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Comment_parent_check_trigger"
    BEFORE INSERT OR UPDATE OF "parentId", "projectId" ON "Comment"
    FOR EACH ROW EXECUTE FUNCTION "Comment_parent_check"();

ALTER INDEX "Comment_shareLinkId_parentId_createdAt_idx" RENAME TO "Comment_projectId_parentId_createdAt_idx";
ALTER TABLE "Comment" RENAME CONSTRAINT "Comment_shareLinkId_fkey" TO "Comment_projectId_fkey";

-- Rename the main table and the names that belong to it
ALTER TABLE "ShareLink" RENAME TO "Project";
ALTER INDEX "ShareLink_tokenHash_key" RENAME TO "Project_tokenHash_key";
ALTER INDEX "ShareLink_ownerId_createdAt_idx" RENAME TO "Project_ownerId_createdAt_idx";
ALTER INDEX "ShareLink_ownerId_clientRequestId_key" RENAME TO "Project_ownerId_clientRequestId_key";
ALTER TABLE "Project" RENAME CONSTRAINT "ShareLink_pkey" TO "Project_pkey";
ALTER TABLE "Project" RENAME CONSTRAINT "ShareLink_ownerId_fkey" TO "Project_ownerId_fkey";
ALTER TABLE "Project" RENAME CONSTRAINT "ShareLink_title_check" TO "Project_title_check";

-- Drop the old kind column, the manual image group, and the old type
ALTER TABLE "Project"
    DROP COLUMN "targetKind",
    DROP COLUMN "manualImageStorageKey",
    DROP COLUMN "manualImageContentType",
    DROP COLUMN "manualImageWidth",
    DROP COLUMN "manualImageHeight",
    DROP COLUMN "manualImageUploadedAt";

DROP TYPE "TargetKind";

-- New status, content, image group, and framing rules
ALTER TABLE "Project" ADD CONSTRAINT "Project_status_token_check" CHECK (
    ("status" = 'DRAFT' AND "tokenHash" IS NULL)
    OR ("status" = 'PUBLISHED' AND "tokenHash" IS NOT NULL AND length(btrim("tokenHash", E' \t\n\r\f\v')) > 0)
);

ALTER TABLE "Project" ADD CONSTRAINT "Project_target_url_check" CHECK (
    "targetUrl" IS NULL
    OR (
        length(btrim("targetUrl", E' \t\n\r\f\v')) > 0
        AND "targetUrl" ~* '^https?://\S+$'
    )
);

ALTER TABLE "Project" ADD CONSTRAINT "Project_published_content_check" CHECK (
    "status" = 'DRAFT'
    OR "targetUrl" IS NOT NULL
    OR num_nonnulls(
        "imageStorageKey",
        "imageFileName",
        "imageContentType",
        "imageSizeBytes",
        "imageWidth",
        "imageHeight"
    ) = 6
);

ALTER TABLE "Project" ADD CONSTRAINT "Project_image_group_check" CHECK (
    num_nonnulls(
        "imageStorageKey",
        "imageFileName",
        "imageContentType",
        "imageSizeBytes",
        "imageWidth",
        "imageHeight"
    ) IN (0, 6)
    AND (
        num_nonnulls(
            "imageStorageKey",
            "imageFileName",
            "imageContentType",
            "imageSizeBytes",
            "imageWidth",
            "imageHeight"
        ) = 0
        OR (
            length(btrim("imageStorageKey", E' \t\n\r\f\v')) > 0
            AND length(btrim("imageFileName", E' \t\n\r\f\v')) > 0
            AND "imageContentType" IN ('image/png', 'image/jpeg', 'image/webp')
            AND "imageSizeBytes" >= 0
            AND "imageWidth" > 0
            AND "imageHeight" > 0
        )
    )
);

ALTER TABLE "Project" ADD CONSTRAINT "Project_framing_pair_check" CHECK (
    (("framingAllowed" IS NULL) = ("framingCheckedAt" IS NULL))
    AND ("framingReason" IS NULL OR ("framingAllowed" = false AND "framingCheckedAt" IS NOT NULL))
    AND ("framingAllowed" IS NULL OR "targetUrl" IS NOT NULL)
);

ALTER TABLE "Project" ADD CONSTRAINT "Project_published_image_framing_check" CHECK (
    "status" = 'DRAFT'
    OR num_nonnulls(
        "imageStorageKey",
        "imageFileName",
        "imageContentType",
        "imageSizeBytes",
        "imageWidth",
        "imageHeight"
    ) < 6
    OR ("framingAllowed" IS NULL AND "framingCheckedAt" IS NULL AND "framingReason" IS NULL)
);

ALTER TABLE "Project" ADD CONSTRAINT "Project_published_live_framing_check" CHECK (
    "status" = 'DRAFT'
    OR num_nonnulls(
        "imageStorageKey",
        "imageFileName",
        "imageContentType",
        "imageSizeBytes",
        "imageWidth",
        "imageHeight"
    ) = 6
    OR ("framingAllowed" IS NOT NULL AND "framingCheckedAt" IS NOT NULL)
);
