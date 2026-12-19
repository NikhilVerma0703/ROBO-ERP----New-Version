-- CR-011 (19 Dec 2026): the Cleaning section, "Cleaning Check Records - After
-- Production". Six new tables: the session (Date + Production / Design Name),
-- its cleaning points, the status updates with their operators, the remarks and
-- the reference photos. Additive only: no existing table is touched.

-- CreateTable
CREATE TABLE "RoboCleaningSession" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "designName" TEXT NOT NULL,
    "designKey" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoboCleaningSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoboCleaningPoint" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "pointKey" TEXT NOT NULL,
    "sectionKey" TEXT NOT NULL,
    "sectionName" TEXT NOT NULL,
    "pointName" TEXT NOT NULL,
    "serialNo" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RoboCleaningPoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoboCleaningUpdate" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "shift" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "recordedBy" TEXT,

    CONSTRAINT "RoboCleaningUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoboCleaningUpdateOperator" (
    "id" TEXT NOT NULL,
    "updateId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "RoboCleaningUpdateOperator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoboCleaningRemark" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "shift" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "recordedBy" TEXT,

    CONSTRAINT "RoboCleaningRemark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoboCleaningPhoto" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "originalData" BYTEA NOT NULL,
    "originalType" TEXT NOT NULL,
    "originalName" TEXT,
    "editedData" BYTEA,
    "editedType" TEXT,
    "edits" JSONB,
    "notes" TEXT,
    "shift" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "recordedBy" TEXT,
    "removedAt" TIMESTAMP(3),
    "removedBy" TEXT,

    CONSTRAINT "RoboCleaningPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoboCleaningSession_updatedAt_idx" ON "RoboCleaningSession"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RoboCleaningSession_date_designKey_key" ON "RoboCleaningSession"("date", "designKey");

-- CreateIndex
CREATE UNIQUE INDEX "RoboCleaningPoint_sessionId_pointKey_key" ON "RoboCleaningPoint"("sessionId", "pointKey");

-- CreateIndex
CREATE INDEX "RoboCleaningUpdate_pointId_at_idx" ON "RoboCleaningUpdate"("pointId", "at");

-- CreateIndex
CREATE INDEX "RoboCleaningUpdateOperator_operatorId_idx" ON "RoboCleaningUpdateOperator"("operatorId");

-- CreateIndex
CREATE UNIQUE INDEX "RoboCleaningUpdateOperator_updateId_operatorId_key" ON "RoboCleaningUpdateOperator"("updateId", "operatorId");

-- CreateIndex
CREATE INDEX "RoboCleaningRemark_pointId_kind_at_idx" ON "RoboCleaningRemark"("pointId", "kind", "at");

-- CreateIndex
CREATE INDEX "RoboCleaningPhoto_pointId_at_idx" ON "RoboCleaningPhoto"("pointId", "at");

-- AddForeignKey
ALTER TABLE "RoboCleaningPoint" ADD CONSTRAINT "RoboCleaningPoint_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "RoboCleaningSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoboCleaningUpdate" ADD CONSTRAINT "RoboCleaningUpdate_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "RoboCleaningPoint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoboCleaningUpdateOperator" ADD CONSTRAINT "RoboCleaningUpdateOperator_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "RoboCleaningUpdate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoboCleaningRemark" ADD CONSTRAINT "RoboCleaningRemark_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "RoboCleaningPoint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoboCleaningPhoto" ADD CONSTRAINT "RoboCleaningPhoto_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "RoboCleaningPoint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

