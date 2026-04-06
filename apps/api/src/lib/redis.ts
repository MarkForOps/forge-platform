import { Redis } from "ioredis";

/**
 * Creates a Redis client for BullMQ workers.
 * Called lazily (only when a pipeline job is actually started).
 */
export function createRedis(): Redis {
  return new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
    maxRetriesPerRequest: null, // Required by BullMQ
  });
}

/** @deprecated — use createRedis() for BullMQ connections */
export const redis = { url: process.env.REDIS_URL || "redis://localhost:6379" };
