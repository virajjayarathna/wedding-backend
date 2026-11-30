/*
  Warnings:

  - You are about to drop the column `brideFatherPhone` on the `WeddingDetails` table. All the data in the column will be lost.
  - You are about to drop the column `bridePhone` on the `WeddingDetails` table. All the data in the column will be lost.
  - You are about to drop the column `groomFatherPhone` on the `WeddingDetails` table. All the data in the column will be lost.
  - You are about to drop the column `groomPhone` on the `WeddingDetails` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "WeddingDetails" DROP COLUMN "brideFatherPhone",
DROP COLUMN "bridePhone",
DROP COLUMN "groomFatherPhone",
DROP COLUMN "groomPhone";
