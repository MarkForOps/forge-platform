-- Wave 5: Content Moderation (Spec 42), Game Retirement (Spec 41), Template Marketplace (Spec 46)

-- Add RETIRING to ProjectStatus enum (Postgres supports ADD VALUE IF NOT EXISTS)
ALTER TYPE "ProjectStatus" ADD VALUE IF NOT EXISTS 'RETIRING';

-- ContentStrike
CREATE TABLE "ContentStrike" (
    "id"        TEXT NOT NULL, "userId" TEXT NOT NULL, "projectId" TEXT NOT NULL,
    "reason"    TEXT NOT NULL, "severity" TEXT NOT NULL,
    "issuedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    CONSTRAINT "ContentStrike_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ContentStrike_userId_idx"    ON "ContentStrike"("userId");
CREATE INDEX "ContentStrike_projectId_idx" ON "ContentStrike"("projectId");

-- ProjectRetirement
CREATE TABLE "ProjectRetirement" (
    "id"               TEXT NOT NULL,
    "projectId"        TEXT NOT NULL,
    "initiatedBy"      TEXT NOT NULL,
    "initiatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifiedAt"       TIMESTAMP(3),
    "removedFromStore" TIMESTAMP(3),
    "dataArchivedAt"   TIMESTAMP(3),
    "completedAt"      TIMESTAMP(3),
    "status"           TEXT NOT NULL DEFAULT 'initiated',
    "playerNotice"     TEXT NOT NULL DEFAULT 'This game is being retired.',
    "retireDate"       TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProjectRetirement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProjectRetirement_projectId_key" ON "ProjectRetirement"("projectId");
CREATE INDEX "ProjectRetirement_status_idx" ON "ProjectRetirement"("status");

-- MarketplaceTemplate
CREATE TABLE "MarketplaceTemplate" (
    "id"              TEXT NOT NULL,
    "projectId"       TEXT NOT NULL,
    "creatorId"       TEXT NOT NULL,
    "title"           TEXT NOT NULL,
    "description"     TEXT NOT NULL,
    "genre"           TEXT NOT NULL,
    "previewImages"   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "price"           DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency"        TEXT NOT NULL DEFAULT 'USD',
    "tags"            TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "downloads"       INTEGER NOT NULL DEFAULT 0,
    "rating"          DOUBLE PRECISION,
    "ratingCount"     INTEGER NOT NULL DEFAULT 0,
    "isApproved"      BOOLEAN NOT NULL DEFAULT false,
    "isPublished"     BOOLEAN NOT NULL DEFAULT false,
    "publishedAt"     TIMESTAMP(3),
    "templateContent" JSONB,
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketplaceTemplate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MarketplaceTemplate_genre_isPublished_idx" ON "MarketplaceTemplate"("genre","isPublished");
CREATE INDEX "MarketplaceTemplate_downloads_idx"          ON "MarketplaceTemplate"("downloads");

-- TemplatePurchase
CREATE TABLE "TemplatePurchase" (
    "id"           TEXT NOT NULL,
    "templateId"   TEXT NOT NULL,
    "buyerId"      TEXT NOT NULL,
    "amount"       DOUBLE PRECISION NOT NULL,
    "creatorEarned" DOUBLE PRECISION NOT NULL,
    "newProjectId" TEXT,
    "purchasedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TemplatePurchase_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TemplatePurchase_buyerId_idx"    ON "TemplatePurchase"("buyerId");
CREATE INDEX "TemplatePurchase_templateId_idx" ON "TemplatePurchase"("templateId");
ALTER TABLE "TemplatePurchase" ADD CONSTRAINT "TemplatePurchase_templateId_fkey"
    FOREIGN KEY ("templateId") REFERENCES "MarketplaceTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
