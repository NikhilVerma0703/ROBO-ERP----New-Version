-- CR-024 (23 Dec 2026): Cleaning Scope Selection. A record remembers which of
-- the five sections it covers. Additive only: one new column, empty for every
-- record there is, and empty means all five sections, as before.

-- AlterTable
ALTER TABLE "RoboCleaningSession" ADD COLUMN "sections" TEXT[] DEFAULT ARRAY[]::TEXT[];
UPDATE "RoboCleaningSession" SET "sections" = ARRAY[]::TEXT[] WHERE "sections" IS NULL;
ALTER TABLE "RoboCleaningSession" ALTER COLUMN "sections" SET NOT NULL;
