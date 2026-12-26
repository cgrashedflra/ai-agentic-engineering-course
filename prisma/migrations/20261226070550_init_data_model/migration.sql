-- CreateEnum
CREATE TYPE "TargetKind" AS ENUM ('LIVE_PAGE', 'IMAGE');

-- CreateEnum
CREATE TYPE "ActorKind" AS ENUM ('SHARER', 'CLIENT');

-- CreateEnum
CREATE TYPE "PinStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareLink" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "title" TEXT,
    "targetKind" "TargetKind" NOT NULL,
    "targetUrl" TEXT,
    "imageStorageKey" TEXT,
    "imageFileName" TEXT,
    "imageContentType" TEXT,
    "imageSizeBytes" INTEGER,
    "imageWidth" INTEGER,
    "imageHeight" INTEGER,
    "commentsClosedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comment" (
    "id" TEXT NOT NULL,
    "shareLinkId" TEXT NOT NULL,
    "parentId" TEXT,
    "authorKind" "ActorKind" NOT NULL,
    "authorUserId" TEXT,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "pinX" DOUBLE PRECISION,
    "pinY" DOUBLE PRECISION,
    "status" "PinStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMP(3),
    "resolvedByKind" "ActorKind",
    "resolvedByUserId" TEXT,
    "resolvedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Comment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "ShareLink_tokenHash_key" ON "ShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ShareLink_ownerId_createdAt_idx" ON "ShareLink"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "Comment_shareLinkId_parentId_createdAt_idx" ON "Comment"("shareLinkId", "parentId", "createdAt");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_shareLinkId_fkey" FOREIGN KEY ("shareLinkId") REFERENCES "ShareLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_resolvedByUserId_fkey" FOREIGN KEY ("resolvedByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddCheckConstraint: target group fits targetKind exactly
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_target_group_check" CHECK (
    (
        "targetKind" = 'LIVE_PAGE'
        AND "targetUrl" IS NOT NULL
        AND length(btrim("targetUrl", E' \t\n\r\f\v')) > 0
        AND "targetUrl" ~* '^https?://\S+$'
        AND "imageStorageKey" IS NULL
        AND "imageFileName" IS NULL
        AND "imageContentType" IS NULL
        AND "imageSizeBytes" IS NULL
        AND "imageWidth" IS NULL
        AND "imageHeight" IS NULL
    )
    OR (
        "targetKind" = 'IMAGE'
        AND "targetUrl" IS NULL
        AND "imageStorageKey" IS NOT NULL
        AND length(btrim("imageStorageKey", E' \t\n\r\f\v')) > 0
        AND "imageFileName" IS NOT NULL
        AND length(btrim("imageFileName", E' \t\n\r\f\v')) > 0
        AND "imageContentType" IS NOT NULL
        AND length(btrim("imageContentType", E' \t\n\r\f\v')) > 0
        AND "imageSizeBytes" IS NOT NULL
        AND "imageSizeBytes" > 0
        AND "imageWidth" IS NOT NULL
        AND "imageWidth" > 0
        AND "imageHeight" IS NOT NULL
        AND "imageHeight" > 0
    )
);

-- AddCheckConstraint: title fits the optional trimmed length rule
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_title_check" CHECK (
    "title" IS NULL
    OR char_length(btrim("title", E' \t\n\r\f\v')) BETWEEN 1 AND 120
);

-- AddCheckConstraint: pin roots carry pin spots, replies carry none, spots stay within the surface
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_pin_shape_check" CHECK (
    (
        ("parentId" IS NULL AND "pinX" IS NOT NULL AND "pinY" IS NOT NULL)
        OR ("parentId" IS NOT NULL AND "pinX" IS NULL AND "pinY" IS NULL)
    )
    AND ("pinX" IS NULL OR ("pinX" >= 0 AND "pinX" <= 1))
    AND ("pinY" IS NULL OR ("pinY" >= 0 AND "pinY" <= 1))
);

-- AddCheckConstraint: author lengths fit, and client entries carry no user id
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_author_check" CHECK (
    char_length(btrim("authorName", E' \t\n\r\f\v')) BETWEEN 1 AND 80
    AND char_length(btrim("body", E' \t\n\r\f\v')) BETWEEN 1 AND 2000
    AND ("authorKind" <> 'CLIENT' OR "authorUserId" IS NULL)
);

-- AddCheckConstraint: resolved fields fit the status and the resolver kind
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_resolved_check" CHECK (
    (
        "status" = 'OPEN'
        AND "resolvedAt" IS NULL
        AND "resolvedByKind" IS NULL
        AND "resolvedByUserId" IS NULL
        AND "resolvedByName" IS NULL
    )
    OR (
        "status" = 'RESOLVED'
        AND "resolvedAt" IS NOT NULL
        AND "resolvedByKind" IS NOT NULL
        AND "resolvedByName" IS NOT NULL
        AND char_length(btrim("resolvedByName", E' \t\n\r\f\v')) > 0
        AND ("resolvedByKind" <> 'CLIENT' OR "resolvedByUserId" IS NULL)
    )
);

-- CreateFunction: a reply parent must be a pin root on the same share link
CREATE FUNCTION "Comment_parent_check"() RETURNS trigger AS $$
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
        IF parent_row."shareLinkId" <> NEW."shareLinkId" THEN
            RAISE EXCEPTION 'reply parent must be on the same share link' USING ERRCODE = '23514';
        END IF;
    END IF;
    IF TG_OP = 'UPDATE' AND EXISTS (SELECT 1 FROM "Comment" AS child WHERE child."parentId" = NEW."id") THEN
        IF NEW."parentId" IS NOT NULL THEN
            RAISE EXCEPTION 'a pin root with replies cannot become a reply' USING ERRCODE = '23514';
        END IF;
        IF NEW."shareLinkId" <> OLD."shareLinkId" THEN
            RAISE EXCEPTION 'a pin root with replies cannot move to another share link' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- CreateTrigger
CREATE TRIGGER "Comment_parent_check_trigger"
    BEFORE INSERT OR UPDATE OF "parentId", "shareLinkId" ON "Comment"
    FOR EACH ROW EXECUTE FUNCTION "Comment_parent_check"();
