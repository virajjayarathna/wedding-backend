-- AlterTable
-- IF NOT EXISTS: these columns were in schema.prisma (used throughout the
-- PDF tab and pdf.service.ts) but no prior migration ever added them — they
-- must have reached at least one real environment via `prisma db push`
-- drift rather than a tracked migration. Safe for a database that already
-- has them (drift) and for one that doesn't (fresh/other environments).
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "brideFatherName" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "brideFatherPhone" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "groomFatherName" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "groomFatherPhone" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfCeremonyName" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfCeremonyTime" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfEndTime" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfFont" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfLogoUrl" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfStartTime" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "pdfWeddingDay" TEXT;
ALTER TABLE "WeddingDetails" ADD COLUMN IF NOT EXISTS "rsvpDeadline" TIMESTAMP(3);
