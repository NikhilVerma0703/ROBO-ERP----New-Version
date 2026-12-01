-- CR-005 (30 Nov 2026): Trial Slab Entry works like Slab Entry — a trial setup
-- takes any number of trial slabs, and "Close Batch" ends the trial batch.
-- Additive only.

-- AlterTable
ALTER TABLE "RoboBatchRecipe" ADD COLUMN     "closedAt" TIMESTAMP(3);

-- Trial setups saved under CR-003 held exactly one slab and were finished once
-- it was saved: those with their slab are closed, so the running shift does
-- not reopen them as a trial batch in progress. A trial setup still waiting for
-- its slab stays open.
UPDATE "RoboBatchRecipe" AS b
SET "closedAt" = CURRENT_TIMESTAMP
WHERE b."isTrial" = true
  AND EXISTS (SELECT 1 FROM "RoboProductionRecord" r WHERE r."batchRecipeId" = b."id");
