-- Wave 1 — Spec 37 (GDPR) + Spec 33 (Performance Monitoring)

-- DataDeletionRequest (GDPR right-to-erasure)
CREATE TABLE "DataDeletionRequest" (
    "id"           TEXT NOT NULL,
    "email"        TEXT NOT NULL,
    "projectId"    TEXT,
    "playerId"     TEXT,
    "requestedAt"  TIMESTAMP(3) NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "completedAt"  TIMESTAMP(3),
    "status"       TEXT NOT NULL DEFAULT 'pending',
    CONSTRAINT "DataDeletionRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DataDeletionRequest_status_idx"       ON "DataDeletionRequest"("status");
CREATE INDEX "DataDeletionRequest_scheduledFor_idx" ON "DataDeletionRequest"("scheduledFor");

-- PerformanceReport (Spec 33 — FPS telemetry)
CREATE TABLE "PerformanceReport" (
    "id"          TEXT NOT NULL,
    "projectId"   TEXT NOT NULL,
    "avgFps"      INTEGER NOT NULL,
    "p5Fps"       INTEGER NOT NULL,
    "deviceModel" TEXT NOT NULL,
    "sampleCount" INTEGER NOT NULL,
    "reportedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PerformanceReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PerformanceReport_projectId_reportedAt_idx" ON "PerformanceReport"("projectId", "reportedAt");
CREATE INDEX "PerformanceReport_projectId_p5Fps_idx"      ON "PerformanceReport"("projectId", "p5Fps");
