-- AlterTable
ALTER TABLE "ShareLink" ADD COLUMN     "framingAllowed" BOOLEAN,
ADD COLUMN     "framingCheckedAt" TIMESTAMP(3),
ADD COLUMN     "manualImageContentType" TEXT,
ADD COLUMN     "manualImageHeight" INTEGER,
ADD COLUMN     "manualImageStorageKey" TEXT,
ADD COLUMN     "manualImageUploadedAt" TIMESTAMP(3),
ADD COLUMN     "manualImageWidth" INTEGER;

-- AddCheckConstraint: framing pair stays together, and image links never carry one
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_framing_pair_check" CHECK (
    (("framingAllowed" IS NULL) = ("framingCheckedAt" IS NULL))
    AND ("targetKind" <> 'IMAGE' OR ("framingAllowed" IS NULL AND "framingCheckedAt" IS NULL))
);

-- AddCheckConstraint: manual image facts are all present or all absent, live page links with framing refused only
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_manual_image_check" CHECK (
    num_nonnulls(
        "manualImageStorageKey",
        "manualImageContentType",
        "manualImageWidth",
        "manualImageHeight",
        "manualImageUploadedAt"
    ) IN (0, 5)
    AND (
        num_nonnulls(
            "manualImageStorageKey",
            "manualImageContentType",
            "manualImageWidth",
            "manualImageHeight",
            "manualImageUploadedAt"
        ) = 0
        OR (
            "targetKind" = 'LIVE_PAGE'
            AND "framingAllowed" = false
            AND length(btrim("manualImageStorageKey", E' \t\n\r\f\v')) > 0
            AND "manualImageContentType" IN ('image/png', 'image/jpeg', 'image/webp')
            AND "manualImageWidth" > 0
            AND "manualImageHeight" > 0
        )
    )
);
