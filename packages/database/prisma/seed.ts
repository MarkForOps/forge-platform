import { PrismaClient, Plan } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "node:path";

// Load .env from repo root
dotenv.config({ path: path.resolve(__dirname, "..", "..", "..", ".env") });

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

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
  await prisma.user.upsert({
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
