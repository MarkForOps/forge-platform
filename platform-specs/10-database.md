# AGENT SPEC: Database Schema
**Agent Name:** database-agent
**Reads:** This file + 00-MASTER.md
**Writes:** `/packages/database/` — Prisma schema + migrations
**Depends On:** Nothing — run first before backend API
**Must Complete Before:** 09-backend-api.md

---

## Your Job

Define the complete database schema for the platform using Prisma ORM. Run the initial migration. Seed the database with test data. The backend API imports from this package.

---

## Step 1: Initialize

```bash
mkdir -p /packages/database
cd /packages/database
npm init -y
npm install prisma @prisma/client
npx prisma init --datasource-provider postgresql
```

---

## Step 2: Write the Complete Schema

Write `prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─────────────────────────────────────────────
// USERS & AUTH
// ─────────────────────────────────────────────

model User {
  id                String    @id @default(cuid())
  email             String    @unique
  passwordHash      String
  plan              Plan      @default(FREE)
  stripeCustomerId  String?   @unique
  stripeSubId       String?   @unique
  creditsRemaining  Int       @default(25)
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  projects          Project[]
  agentLogs         AgentLog[]

  @@index([email])
}

enum Plan {
  FREE       // 25 credits/month, web only
  CREATOR    // 500 credits/month, mobile publish, 15% rev share
  PRO        // 2000 credits/month, own developer accounts
  STUDIO     // Unlimited credits, team seats, API access
}

// ─────────────────────────────────────────────
// PROJECTS (GAMES)
// ─────────────────────────────────────────────

model Project {
  id              String          @id @default(cuid())
  userId          String
  user            User            @relation(fields: [userId], references: [id], onDelete: Cascade)

  title           String          @default("Untitled Game")
  description     String          // Original user prompt
  status          ProjectStatus   @default(PENDING)
  currentStage    Int             @default(0) // 0–7

  // GDD data (denormalized for quick access)
  genre           String?
  artStyle        String?
  platform        String[]        @default([])

  // File paths
  gddPath         String?         // S3 path to gdd.json
  assetsPath      String?         // S3 path to assets/
  gamePath        String?         // S3 path to compiled game
  buildsPath      String?         // S3 path to .ipa + .aab

  // Publishing
  publishedAt     DateTime?
  appStoreUrl     String?
  googlePlayUrl   String?
  publishStatus   PublishStatus   @default(UNPUBLISHED)

  // Revenue tracking (for rev share calculation)
  totalRevenue    Float           @default(0)
  platformShare   Float           @default(0)

  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt

  agentLogs       AgentLog[]
  pipelineJobs    PipelineJob[]

  @@index([userId])
  @@index([status])
}

enum ProjectStatus {
  PENDING       // Just created, pipeline not started
  BUILDING      // Pipeline running
  READY         // Pipeline complete, game built
  PUBLISHING    // Store submission in progress
  PUBLISHED     // Live in stores
  FAILED        // Pipeline or submission failed
  ARCHIVED      // User archived
}

enum PublishStatus {
  UNPUBLISHED
  PENDING_REVIEW
  IN_REVIEW
  APPROVED
  REJECTED
  LIVE
}

// ─────────────────────────────────────────────
// PIPELINE TRACKING
// ─────────────────────────────────────────────

model PipelineJob {
  id          String      @id @default(cuid())
  projectId   String
  project     Project     @relation(fields: [projectId], references: [id], onDelete: Cascade)

  jobId       String      @unique  // BullMQ job ID
  status      JobStatus   @default(QUEUED)
  type        String      // "build" | "publish"
  startedAt   DateTime?
  completedAt DateTime?
  errorMessage String?

  createdAt   DateTime    @default(now())

  @@index([projectId])
  @@index([jobId])
}

enum JobStatus {
  QUEUED
  RUNNING
  COMPLETE
  FAILED
}

// ─────────────────────────────────────────────
// AGENT LOGS
// ─────────────────────────────────────────────

model AgentLog {
  id          String    @id @default(cuid())
  projectId   String
  project     Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  userId      String
  user        User      @relation(fields: [userId], references: [id])

  agentName   String    // e.g. "game-design-agent"
  stage       Int
  output      String    @db.Text
  tokensUsed  Int       @default(0)
  durationMs  Int       @default(0)
  success     Boolean   @default(true)

  createdAt   DateTime  @default(now())

  @@index([projectId])
  @@index([agentName])
}

// ─────────────────────────────────────────────
// CREDITS & BILLING
// ─────────────────────────────────────────────

model CreditTransaction {
  id          String            @id @default(cuid())
  userId      String
  amount      Int               // Positive = added, negative = consumed
  type        TransactionType
  description String
  projectId   String?
  createdAt   DateTime          @default(now())

  @@index([userId])
}

enum TransactionType {
  MONTHLY_GRANT     // Plan renewal credit top-up
  PIPELINE_CONSUME  // Building a game
  ASSET_CONSUME     // Individual asset generation
  PURCHASE          // Bought more credits
  REFUND            // Credit refund
}

// ─────────────────────────────────────────────
// PLATFORM SETTINGS
// ─────────────────────────────────────────────

model Setting {
  key       String    @id
  value     String
  updatedAt DateTime  @updatedAt
}
```

---

## Step 3: Run the Migration

```bash
cd /packages/database

# Create initial migration
npx prisma migrate dev --name init

# Generate Prisma client
npx prisma generate
```

---

## Step 4: Write the Seed File

Write `prisma/seed.ts`:

```typescript
import { PrismaClient, Plan } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function seed() {
  console.log("Seeding database...");

  // Test user — Free plan
  const freeUser = await prisma.user.upsert({
    where: { email: "test-free@example.com" },
    update: {},
    create: {
      email: "test-free@example.com",
      passwordHash: await bcrypt.hash("password123", 12),
      plan: Plan.FREE,
      creditsRemaining: 25,
    },
  });

  // Test user — Pro plan
  const proUser = await prisma.user.upsert({
    where: { email: "test-pro@example.com" },
    update: {},
    create: {
      email: "test-pro@example.com",
      passwordHash: await bcrypt.hash("password123", 12),
      plan: Plan.PRO,
      creditsRemaining: 2000,
    },
  });

  // Sample project for testing the pipeline
  await prisma.project.upsert({
    where: { id: "sample-project-001" },
    update: {},
    create: {
      id: "sample-project-001",
      userId: freeUser.id,
      title: "Rune Match",
      description: "A puzzle game where you match ancient runes to open temple doors",
      status: "PENDING",
      platform: ["ios", "android"],
    },
  });

  // Platform settings
  await prisma.setting.upsert({
    where: { key: "maintenance_mode" },
    update: {},
    create: { key: "maintenance_mode", value: "false" },
  });

  await prisma.setting.upsert({
    where: { key: "revenue_share_percentage" },
    update: {},
    create: { key: "revenue_share_percentage", value: "15" },
  });

  console.log("Seed complete.");
  console.log("Test accounts:");
  console.log("  Free: test-free@example.com / password123");
  console.log("  Pro:  test-pro@example.com / password123");
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
```

Add to `package.json`:
```json
{
  "prisma": {
    "seed": "tsx prisma/seed.ts"
  }
}
```

Run: `npx prisma db seed`

---

## Step 5: Export the Prisma Client

Write `src/index.ts`:

```typescript
export { PrismaClient } from "@prisma/client";
export * from "@prisma/client";

import { PrismaClient } from "@prisma/client";

// Singleton pattern — prevents multiple connections in dev with hot reload
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma || new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["query", "error"] : ["error"],
});

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

---

## Step 6: Write Completion Status

Write `/packages/database/database-agent-complete.json`:

```json
{
  "agent": "database-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "tablesCreated": ["User", "Project", "PipelineJob", "AgentLog", "CreditTransaction", "Setting"],
  "migrationRan": true,
  "seedRan": true,
  "nextAgent": "09-backend-api.md can now start"
}
```
