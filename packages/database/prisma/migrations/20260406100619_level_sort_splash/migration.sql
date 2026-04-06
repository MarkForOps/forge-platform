-- AlterTable
ALTER TABLE "Level" ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "width" SET DEFAULT 60;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "splashConfig" JSONB;
