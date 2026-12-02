-- CR-006 (2 Dec 2026): Slab Entry and Trial Slab Entry keep the Production
-- Date, S.No. and Slab Number the operator set, across a refresh, a reload and
-- signing in again. One row per page. Additive only.

-- CreateTable
CREATE TABLE "RoboEntryDraft" (
    "page" TEXT NOT NULL,
    "setupId" TEXT,
    "productionDate" TEXT,
    "productionDateManual" BOOLEAN NOT NULL DEFAULT false,
    "serialNumber" TEXT,
    "slabNumber" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoboEntryDraft_pkey" PRIMARY KEY ("page")
);
