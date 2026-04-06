/**
 * Score API tests
 * These run against the actual Express app with a mocked prisma client.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// Mock prisma before importing the app
vi.mock("../lib/prisma", () => ({
  prisma: {
    scoreEntry: {
      findFirst:  vi.fn(),
      findMany:   vi.fn(),
      create:     vi.fn(),
      update:     vi.fn(),
    },
  },
}));

// Mock auth middleware so every request is "authenticated"
vi.mock("../middleware/auth.middleware", () => ({
  requireAuth: (_req: any, _res: any, next: any) => { _req.userId = "test-user-id"; next(); },
}));

import { prisma }   from "../lib/prisma";
import { createApp } from "../app";   // assumes app factory is exported separately

const app = createApp();
const mockPrisma = prisma as any;

beforeEach(() => { vi.clearAllMocks(); });

describe("POST /scores/:projectId", () => {
  it("creates a new score entry", async () => {
    mockPrisma.scoreEntry.findFirst.mockResolvedValue(null);
    mockPrisma.scoreEntry.create.mockResolvedValue({ id: "s1", score: 500, playerName: "Alice" });

    const res = await request(app)
      .post("/scores/proj-123")
      .send({ playerName: "Alice", score: 500 });

    expect(res.status).toBe(201);
    expect(res.body.recorded).toBe(true);
    expect(mockPrisma.scoreEntry.create).toHaveBeenCalledOnce();
  });

  it("updates if new score is higher than personal best", async () => {
    mockPrisma.scoreEntry.findFirst.mockResolvedValue({ id: "s1", score: 300, playerName: "Bob" });
    mockPrisma.scoreEntry.update.mockResolvedValue({ id: "s1", score: 600 });

    const res = await request(app)
      .post("/scores/proj-123")
      .send({ playerName: "Bob", score: 600 });

    expect(res.status).toBe(200);
    expect(res.body.recorded).toBe(true);
    expect(res.body.best).toBe(600);
    expect(mockPrisma.scoreEntry.update).toHaveBeenCalledOnce();
  });

  it("does not update if new score is lower", async () => {
    mockPrisma.scoreEntry.findFirst.mockResolvedValue({ id: "s1", score: 800, playerName: "Carol" });

    const res = await request(app)
      .post("/scores/proj-123")
      .send({ playerName: "Carol", score: 200 });

    expect(res.status).toBe(200);
    expect(res.body.recorded).toBe(false);
    expect(res.body.best).toBe(800);
    expect(mockPrisma.scoreEntry.update).not.toHaveBeenCalled();
  });

  it("rejects invalid score", async () => {
    const res = await request(app)
      .post("/scores/proj-123")
      .send({ score: -10 });
    expect(res.status).toBe(400);
  });
});

describe("GET /scores/:projectId", () => {
  it("returns top 10 scores ordered by score desc", async () => {
    const entries = [
      { playerName: "A", score: 1000, createdAt: new Date() },
      { playerName: "B", score:  800, createdAt: new Date() },
    ];
    mockPrisma.scoreEntry.findMany.mockResolvedValue(entries);

    const res = await request(app).get("/scores/proj-123");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].score).toBe(1000);
  });
});
