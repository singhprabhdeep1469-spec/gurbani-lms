-- AlterEnum
ALTER TYPE "BlockType" ADD VALUE 'RECITATION';

-- AlterEnum
ALTER TYPE "ConsentKind" ADD VALUE 'VOICE_RECORDING';

-- AlterTable
ALTER TABLE "AudioAsset" ADD COLUMN     "reciter" TEXT,
ADD COLUMN     "rightsConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "sizeBytes" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "AudioAsset_kind_expiresAt_idx" ON "AudioAsset"("kind", "expiresAt");

-- CreateIndex
CREATE INDEX "AudioAsset_uploadedById_idx" ON "AudioAsset"("uploadedById");
