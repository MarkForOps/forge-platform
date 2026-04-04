export { PrismaClient } from "@prisma/client";
export * from "@prisma/client";

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Singleton Prisma client instance.
 * Prevents multiple database connections during hot-reloading in development.
 * All packages and apps should import `prisma` from this module rather than
 * instantiating PrismaClient directly.
 *
 * Uses the PrismaPg adapter (Prisma v7+) so the connection URL is supplied
 * at runtime via the DATABASE_URL environment variable, not in schema.prisma.
 */
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL!;
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error"]
        : ["error"],
  });
}

export const prisma = globalForPrisma.prisma || createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
