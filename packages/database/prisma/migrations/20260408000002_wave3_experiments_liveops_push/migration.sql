-- Wave 3: A/B Experiments (Spec 39), LiveOps Events (Spec 38), FCM push token (Spec 48)

-- CreateTable: Experiment
CREATE TABLE "Experiment" (
    "id"            TEXT        NOT NULL,
    "projectId"     TEXT        NOT NULL,
    "name"          TEXT        NOT NULL,
    "description"   TEXT,
    "status"        TEXT        NOT NULL DEFAULT 'draft',
    "variantA"      JSONB       NOT NULL,
    "variantB"      JSONB       NOT NULL,
    "splitPercent"  INTEGER     NOT NULL DEFAULT 50,
    "startedAt"     TIMESTAMP(3),
    "endedAt"       TIMESTAMP(3),
    "winnerVariant" TEXT,
    "createdBy"     TEXT        NOT NULL,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Experiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ExperimentAssignment
CREATE TABLE "ExperimentAssignment" (
    "id"           TEXT        NOT NULL,
    "experimentId" TEXT        NOT NULL,
    "playerId"     TEXT        NOT NULL,
    "variant"      TEXT        NOT NULL,
    "assignedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExperimentAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable: LiveOpsEvent
CREATE TABLE "LiveOpsEvent" (
    "id"           TEXT        NOT NULL,
    "projectId"    TEXT        NOT NULL,
    "name"         TEXT        NOT NULL,
    "description"  TEXT,
    "type"         TEXT        NOT NULL,
    "startsAt"     TIMESTAMP(3) NOT NULL,
    "endsAt"       TIMESTAMP(3) NOT NULL,
    "contentPatch" JSONB       NOT NULL,
    "isActive"     BOOLEAN     NOT NULL DEFAULT false,
    "createdBy"    TEXT        NOT NULL,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LiveOpsEvent_pkey" PRIMARY KEY ("id")
);

-- AlterTable: Add fcmToken to PlayerAccount (Spec 48)
ALTER TABLE "PlayerAccount" ADD COLUMN "fcmToken" TEXT;

-- CreateIndex: Experiment
CREATE INDEX "Experiment_projectId_status_idx" ON "Experiment"("projectId", "status");

-- CreateIndex: ExperimentAssignment
CREATE UNIQUE INDEX "ExperimentAssignment_experimentId_playerId_key" ON "ExperimentAssignment"("experimentId", "playerId");
CREATE INDEX "ExperimentAssignment_experimentId_variant_idx" ON "ExperimentAssignment"("experimentId", "variant");

-- CreateIndex: LiveOpsEvent
CREATE INDEX "LiveOpsEvent_projectId_startsAt_idx" ON "LiveOpsEvent"("projectId", "startsAt");
CREATE INDEX "LiveOpsEvent_projectId_isActive_idx" ON "LiveOpsEvent"("projectId", "isActive");

-- AddForeignKey: ExperimentAssignment → Experiment
ALTER TABLE "ExperimentAssignment" ADD CONSTRAINT "ExperimentAssignment_experimentId_fkey"
    FOREIGN KEY ("experimentId") REFERENCES "Experiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
