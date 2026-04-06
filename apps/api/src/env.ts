/**
 * Environment loader — MUST be the very first import in index.ts.
 * In CJS (how tsx compiles TS), this module's body runs before any
 * subsequent require() call, guaranteeing DATABASE_URL etc. are set
 * before Prisma, BullMQ, or any other package reads process.env.
 */
import { config } from "dotenv";
import { resolve } from "node:path";

// Load root .env (two levels above apps/api/src)
config({ path: resolve(__dirname, "..", "..", "..", ".env") });
