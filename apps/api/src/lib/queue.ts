import { Queue } from "bullmq";
import { redis } from "./redis";

/**
 * BullMQ queue definitions.
 * pipeline — processes game creation jobs stage by stage.
 * publish  — handles App Store / Google Play submission jobs.
 */
export const pipelineQueue = new Queue("pipeline", { connection: redis });
export const publishQueue = new Queue("publish", { connection: redis });
