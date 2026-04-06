/**
 * Analytics route tests — POST /analytics/events and GET /analytics/summary
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../lib/prisma", () => ({
  prisma: {
    project:  { findUnique: vi.fn(), findMany: vi.fn() },
    agentLog: { create: vi.fn(), findMany: vi.fn() },
  },
}));

vi.mock("../middleware/auth.middleware", () => ({
  requireAuth: (_req: any, _res: any, next: any) => { _req.userId = "user-1"; next(); },
}));

import { prisma }    from "../lib/prisma";
import { createApp } from "../app";

const app        = createApp();
const mockProject = prisma.project as any;
const mockLog     = prisma.agentLog  as any;

beforeEach(() => vi.clearAllMocks());

// ── POST /analytics/events ─────────────────────────────────────────────────────

describe("POST /analytics/events", () => {
  it("returns 400 when projectId or event are missing", async () => {
    const res = await request(app).post("/analytics/events").send({ event: "level_start" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/projectId.*event/i);
  });

  it("silently drops (202) when project does not exist", async () => {
    mockProject.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .post("/analytics/events")
      .send({ projectId: "ghost", event: "level_start" });
    expect(res.status).toBe(202);
    expect(mockLog.create).not.toHaveBeenCalled();
  });

  it("records the event and returns 202", async () => {
    mockProject.findUnique.mockResolvedValue({ userId: "user-1" });
    mockLog.create.mockResolvedValue({});

    const res = await request(app)
      .post("/analytics/events")
      .send({ projectId: "proj-1", event: "level_complete", data: { score: 500 } });

    expect(res.status).toBe(202);
    expect(mockLog.create).toHaveBeenCalledOnce();
    const call = mockLog.create.mock.calls[0][0].data;
    expect(call.agentName).toBe("analytics");
    expect(call.tokensUsed).toBe(0);
    expect(call.durationMs).toBe(0);
    const output = JSON.parse(call.output);
    expect(output.event).toBe("level_complete");
    expect(output.data.score).toBe(500);
  });

  it("returns 202 even when the DB insert throws", async () => {
    mockProject.findUnique.mockResolvedValue({ userId: "user-1" });
    mockLog.create.mockRejectedValue(new Error("DB down"));

    const res = await request(app)
      .post("/analytics/events")
      .send({ projectId: "proj-1", event: "crash" });

    expect(res.status).toBe(202);
  });
});

// ── GET /analytics/summary ─────────────────────────────────────────────────────

describe("GET /analytics/summary", () => {
  const now = new Date();

  it("returns aggregated stats for the authenticated user", async () => {
    mockProject.findMany.mockResolvedValue([
      { id: "p1", status: "READY",    createdAt: now, title: "Game A" },
      { id: "p2", status: "BUILDING", createdAt: now, title: "Game B" },
      { id: "p3", status: "FAILED",   createdAt: now, title: "Game C" },
    ]);
    mockLog.findMany.mockResolvedValue([
      { stage: 1, agentName: "game-design", tokensUsed: 100, durationMs: 2000, success: true, createdAt: now },
      { stage: 1, agentName: "game-design", tokensUsed: 200, durationMs: 3000, success: true, createdAt: now },
    ]);

    const res = await request(app).get("/analytics/summary");

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.ready).toBe(1);
    expect(res.body.building).toBe(1);
    expect(res.body.failed).toBe(1);
    expect(res.body.totalTokens).toBe(300);
    expect(res.body.stageStats).toHaveLength(1);
    expect(res.body.stageStats[0].avgTokens).toBe(150);
    expect(res.body.stageStats[0].avgDurationMs).toBe(2500);
    expect(res.body.recentBuilds).toHaveLength(1);
    expect(res.body.recentBuilds[0].title).toBe("Game A");
  });

  it("handles zero projects and logs gracefully", async () => {
    mockProject.findMany.mockResolvedValue([]);
    mockLog.findMany.mockResolvedValue([]);

    const res = await request(app).get("/analytics/summary");

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect(res.body.totalTokens).toBe(0);
    expect(res.body.stageStats).toHaveLength(0);
    expect(res.body.recentBuilds).toHaveLength(0);
  });
});
