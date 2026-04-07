-- AlterTable: add levelType and cinematicUrl to Level
ALTER TABLE "Level" ADD COLUMN "levelType" TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE "Level" ADD COLUMN "cinematicUrl" TEXT;
