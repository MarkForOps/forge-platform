import { Redis } from "ioredis";

/**
 * Singleton Redis client used by BullMQ queues and the pipeline worker.
 * Reads REDIS_URL from environment (defaults to localhost for dev).
 */
const globalForRedis = globalThis as unknown as { redis: Redis };

export const redis =
  globalForRedis.redis ||
  new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
    maxRetriesPerRequest: null, // Required by BullMQ
  });

if (process.env.NODE_ENV !== "production") globalForRedis.redis = redis;
