-- DropForeignKey
ALTER TABLE "VocabCard" DROP CONSTRAINT "VocabCard_lineId_fkey";

-- AlterTable
ALTER TABLE "VocabCard" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "term" TEXT,
ALTER COLUMN "lineId" DROP NOT NULL,
ALTER COLUMN "wordIndex" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "VocabCard_courseId_position_idx" ON "VocabCard"("courseId", "position");

-- AddForeignKey
ALTER TABLE "VocabCard" ADD CONSTRAINT "VocabCard_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "GurbaniLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Exactly one of (lineId + wordIndex) or term.
ALTER TABLE "VocabCard" ADD CONSTRAINT "VocabCard_line_or_term" CHECK (
  ("lineId" IS NOT NULL AND "wordIndex" IS NOT NULL AND "term" IS NULL)
  OR ("lineId" IS NULL AND "wordIndex" IS NULL AND "term" IS NOT NULL)
);
