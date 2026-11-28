-- AlterTable: add flexible RSVP point-of-contact list to WeddingDetails
ALTER TABLE "WeddingDetails" ADD COLUMN "rsvpContacts" JSONB NOT NULL DEFAULT '[]';

-- AlterTable: replace fixed Bride/Groom RSVP contact selection on Guest
-- with optional references into WeddingDetails.rsvpContacts
ALTER TABLE "Guest" ADD COLUMN "firstRsvpContactId" TEXT;
ALTER TABLE "Guest" ADD COLUMN "secondRsvpContactId" TEXT;
-- IF EXISTS: these columns/types were never created by a tracked migration
-- (added out-of-band on an earlier dev database), so replaying this
-- migration from scratch on a fresh database has nothing to drop.
ALTER TABLE "Guest" DROP COLUMN IF EXISTS "brideRsvpContact";
ALTER TABLE "Guest" DROP COLUMN IF EXISTS "groomRsvpContact";

-- DropEnum
DROP TYPE IF EXISTS "BrideContact";
DROP TYPE IF EXISTS "GroomContact";
