import { Queue } from "bullmq";
import { createRedis } from "./redis";

/**
 * BullMQ queue definitions — created lazily so the API server boots
 * even when Redis is unavailable. Auth and project CRUD work without Redis;
 * only pipeline/publish features require it.
 */

let _pipelineQueue: Queue | null = null;
let _publishQueue: Queue | null = null;

export function getPipelineQueue(): Queue {
  if (!_pipelineQueue) {
    _pipelineQueue = new Queue("pipeline", { connection: createRedis() });
  }
  return _pipelineQueue;
}

export function getPublishQueue(): Queue {
  if (!_publishQueue) {
    _publishQueue = new Queue("publish", { connection: createRedis() });
  }
  return _publishQueue;
}

/** Back-compat named exports — these DO NOT connect at import time */
export const pipelineQueue = { add: (name: string, data: unknown, opts?: unknown) => getPipelineQueue().add(name, data, opts as any) } as unknown as Queue;
export const publishQueue  = { add: (name: string, data: unknown, opts?: unknown) => getPublishQueue().add(name, data, opts as any)  } as unknown as Queue;
