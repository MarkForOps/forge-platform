-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "scoringConfig" JSONB,
ADD COLUMN     "targetPlatforms" TEXT[] DEFAULT ARRAY['web']::TEXT[],
ADD COLUMN     "userArtPath" TEXT,
ADD COLUMN     "userArtUrl" TEXT;
