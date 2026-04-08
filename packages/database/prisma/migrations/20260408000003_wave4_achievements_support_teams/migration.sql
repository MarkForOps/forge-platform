-- Wave 4: Achievements (Spec 43), Player Support (Spec 40), Team Collaboration (Spec 45)

-- Achievement
CREATE TABLE "Achievement" (
    "id"          TEXT NOT NULL, "projectId" TEXT NOT NULL, "name" TEXT NOT NULL,
    "description" TEXT NOT NULL, "icon" TEXT NOT NULL DEFAULT '🏆',
    "condition"   TEXT NOT NULL, "threshold" INTEGER NOT NULL DEFAULT 1,
    "points"      INTEGER NOT NULL DEFAULT 10,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Achievement_projectId_idx" ON "Achievement"("projectId");

-- PlayerAchievement
CREATE TABLE "PlayerAchievement" (
    "id" TEXT NOT NULL, "achievementId" TEXT NOT NULL, "playerId" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlayerAchievement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlayerAchievement_achievementId_playerId_key" ON "PlayerAchievement"("achievementId","playerId");
CREATE INDEX "PlayerAchievement_playerId_idx" ON "PlayerAchievement"("playerId");
ALTER TABLE "PlayerAchievement" ADD CONSTRAINT "PlayerAchievement_achievementId_fkey"
    FOREIGN KEY ("achievementId") REFERENCES "Achievement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SupportTicket
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL, "projectId" TEXT NOT NULL, "type" TEXT NOT NULL,
    "message" TEXT NOT NULL, "levelId" INTEGER,
    "deviceInfo" JSONB NOT NULL, "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SupportTicket_projectId_status_idx" ON "SupportTicket"("projectId","status");
CREATE INDEX "SupportTicket_projectId_createdAt_idx" ON "SupportTicket"("projectId","createdAt");

-- Team
CREATE TABLE "Team" (
    "id" TEXT NOT NULL, "name" TEXT NOT NULL, "ownerId" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'STUDIO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- TeamMember
CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'editor',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invitedBy" TEXT NOT NULL,
    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TeamMember_teamId_userId_key" ON "TeamMember"("teamId","userId");
CREATE INDEX "TeamMember_userId_idx" ON "TeamMember"("userId");
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- TeamInvite
CREATE TABLE "TeamInvite" (
    "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'editor', "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL, "usedAt" TIMESTAMP(3),
    "invitedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TeamInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TeamInvite_token_key" ON "TeamInvite"("token");
CREATE INDEX "TeamInvite_token_idx" ON "TeamInvite"("token");
CREATE INDEX "TeamInvite_email_idx" ON "TeamInvite"("email");

-- EditLock
CREATE TABLE "EditLock" (
    "id" TEXT NOT NULL, "projectId" TEXT NOT NULL, "resource" TEXT NOT NULL,
    "lockedBy" TEXT NOT NULL,
    "lockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EditLock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EditLock_projectId_resource_key" ON "EditLock"("projectId","resource");
CREATE INDEX "EditLock_projectId_idx" ON "EditLock"("projectId");
