-- AlterTable
ALTER TABLE "ShareLink" ADD COLUMN     "clientRequestId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ShareLink_ownerId_clientRequestId_key" ON "ShareLink"("ownerId", "clientRequestId");
