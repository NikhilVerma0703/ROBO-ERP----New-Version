-- CR-012 (19 Dec 2026): the cleaning points become a Master List, the incharge
-- can correct and clear a row, and a finished record keeps its own list.
-- Additive only: one new table and new empty columns on the Cleaning tables.

-- CreateTable
CREATE TABLE "RoboCleaningMasterPoint" (
    "id" TEXT NOT NULL,
    "sectionKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoboCleaningMasterPoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RoboCleaningMasterPoint_sectionKey_nameKey_key" ON "RoboCleaningMasterPoint"("sectionKey", "nameKey");

-- AlterTable
ALTER TABLE "RoboCleaningSession" ADD COLUMN     "finished" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "listFixedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RoboCleaningPoint" ADD COLUMN     "removedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RoboCleaningUpdate" ADD COLUMN     "clearedAt" TIMESTAMP(3),
ADD COLUMN     "clearedBy" TEXT;

-- AlterTable
ALTER TABLE "RoboCleaningRemark" ADD COLUMN     "clearedAt" TIMESTAMP(3),
ADD COLUMN     "clearedBy" TEXT;

-- CreateIndex
CREATE INDEX "RoboCleaningSession_finished_idx" ON "RoboCleaningSession"("finished");

-- The 31 points of the check sheet, as the first Master List. The ids are the
-- keys the records already saved hold, so those records follow the list too.
INSERT INTO "RoboCleaningMasterPoint" ("id", "sectionKey", "name", "nameKey", "position", "updatedAt") VALUES
    ('roycut1-frame', 'roycut1', 'Frame Cleaning', 'framecleaning', 1, CURRENT_TIMESTAMP),
    ('roycut1-belt', 'roycut1', 'Belt Cleaning', 'beltcleaning', 2, CURRENT_TIMESTAMP),
    ('roycut1-powder', 'roycut1', 'Powder Unloading', 'powderunloading', 3, CURRENT_TIMESTAMP),
    ('roycut1-floor', 'roycut1', 'Floor Cleaning', 'floorcleaning', 4, CURRENT_TIMESTAMP),
    ('roycut1-nozzle', 'roycut1', 'Nozzle Cleaning', 'nozzlecleaning', 5, CURRENT_TIMESTAMP),
    ('roycut1-magazine', 'roycut1', 'Tool Magazine Cleaning', 'toolmagazinecleaning', 6, CURRENT_TIMESTAMP),
    ('roycut1-tools', 'roycut1', 'All Tools Condition', 'alltoolscondition', 7, CURRENT_TIMESTAMP),
    ('roymix-frame', 'roymix', 'Frame Cleaning', 'framecleaning', 1, CURRENT_TIMESTAMP),
    ('roymix-belt', 'roymix', 'Belt Cleaning', 'beltcleaning', 2, CURRENT_TIMESTAMP),
    ('roymix-material', 'roymix', 'Material Unloading', 'materialunloading', 3, CURRENT_TIMESTAMP),
    ('roymix-bowl', 'roymix', 'Bowl Cleaning', 'bowlcleaning', 4, CURRENT_TIMESTAMP),
    ('roymix-spindle', 'roymix', 'Bowl & Spindle Condition', 'bowl&spindlecondition', 5, CURRENT_TIMESTAMP),
    ('roymix-floor', 'roymix', 'Floor Cleaning', 'floorcleaning', 6, CURRENT_TIMESTAMP),
    ('roymix-nozzle', 'roymix', 'Nozzle Cleaning', 'nozzlecleaning', 7, CURRENT_TIMESTAMP),
    ('roycut2-frame', 'roycut2', 'Frame Cleaning', 'framecleaning', 1, CURRENT_TIMESTAMP),
    ('roycut2-belt', 'roycut2', 'Belt Cleaning', 'beltcleaning', 2, CURRENT_TIMESTAMP),
    ('roycut2-powder', 'roycut2', 'Powder Unloading', 'powderunloading', 3, CURRENT_TIMESTAMP),
    ('roycut2-floor', 'roycut2', 'Floor Cleaning', 'floorcleaning', 4, CURRENT_TIMESTAMP),
    ('roycut2-nozzle', 'roycut2', 'Nozzle Cleaning', 'nozzlecleaning', 5, CURRENT_TIMESTAMP),
    ('roycut2-magazine', 'roycut2', 'Tool Magazine Cleaning', 'toolmagazinecleaning', 6, CURRENT_TIMESTAMP),
    ('roycut2-tools', 'roycut2', 'All Tools Condition', 'alltoolscondition', 7, CURRENT_TIMESTAMP),
    ('roycut3-frame', 'roycut3', 'Frame Cleaning', 'framecleaning', 1, CURRENT_TIMESTAMP),
    ('roycut3-belt', 'roycut3', 'Belt Cleaning', 'beltcleaning', 2, CURRENT_TIMESTAMP),
    ('roycut3-powder', 'roycut3', 'Powder Unloading', 'powderunloading', 3, CURRENT_TIMESTAMP),
    ('roycut3-floor', 'roycut3', 'Floor Cleaning', 'floorcleaning', 4, CURRENT_TIMESTAMP),
    ('roycut3-nozzle', 'roycut3', 'Nozzle Cleaning', 'nozzlecleaning', 5, CURRENT_TIMESTAMP),
    ('roycut3-magazine', 'roycut3', 'Tool Magazine Cleaning', 'toolmagazinecleaning', 6, CURRENT_TIMESTAMP),
    ('roycut3-tools', 'roycut3', 'All Tools Condition', 'alltoolscondition', 7, CURRENT_TIMESTAMP),
    ('pigment-tank', 'pigment', 'Tank Unloading', 'tankunloading', 1, CURRENT_TIMESTAMP),
    ('pigment-pump', 'pigment', 'Tank / Pump Cleaning', 'tank/pumpcleaning', 2, CURRENT_TIMESTAMP),
    ('pigment-floor', 'pigment', 'Floor Cleaning', 'floorcleaning', 3, CURRENT_TIMESTAMP);

-- Records saved under CR-011 whose every point is already Completed are
-- finished ones, and keep the list they were finished with.
UPDATE "RoboCleaningSession" AS s
SET "finished" = true, "listFixedAt" = s."updatedAt"
WHERE EXISTS (SELECT 1 FROM "RoboCleaningPoint" p WHERE p."sessionId" = s."id")
  AND NOT EXISTS (
    SELECT 1 FROM "RoboCleaningPoint" p
    WHERE p."sessionId" = s."id"
      AND COALESCE((SELECT u."status" FROM "RoboCleaningUpdate" u WHERE u."pointId" = p."id" ORDER BY u."at" DESC, u."id" DESC LIMIT 1), '') <> 'COMPLETED'
  );
