/**
 * Public game routes — no auth required.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import * as fs from "fs";

vi.mock("../lib/prisma", () => ({
  prisma: {
    project:    { findUnique: vi.fn() },
    scoreEntry: { findMany:   vi.fn() },
  },
}));

vi.mock("fs", async () => {
  const actual = await vi.importActual<typeof import("fs")>("fs");
  return { ...actual, existsSync: vi.fn() };
});

import { prisma }    from "../lib/prisma";
import { createApp } from "../app";

const app         = createApp();
const mockProject = prisma.project as any;
const mockScore   = prisma.scoreEntry as any;
const mockExists  = fs.existsSync as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => vi.clearAllMocks());

describe("GET /games/:id/meta", () => {
  it("returns game metadata with top scores", async () => {
    mockProject.findUnique.mockResolvedValue({
      id: "g1", title: "Neon Runner", description: "A fast-paced runner",
      status: "READY", createdAt: new Date(),
    });
    mockScore.findMany.mockResolvedValue([
      { playerName: "Alice", score: 1000 },
      { playerName: "Bob",   score:  800 },
    ]);

    const res = await request(app).get("/games/g1/meta");
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Neon Runner");
    expect(res.body.topScores).toHaveLength(2);
    expect(res.body.topScores[0].score).toBe(1000);
  });

  it("returns 404 for non-existent game", async () => {
    mockProject.findUnique.mockResolvedValue(null);
    const res = await request(app).get("/games/nonexistent/meta");
    expect(res.status).toBe(404);
  });

  it("returns 404 for PENDING (not yet built) game", async () => {
    mockProject.findUnique.mockResolvedValue({
      id: "g2", title: "Building...", status: "PENDING",
    });
    const res = await request(app).get("/games/g2/meta");
    expect(res.status).toBe(404);
  });
});

describe("GET /games/:id", () => {
  it("reaches the sendFile branch for a READY game (sendFile fails in test env, not with our 404 HTML)", async () => {
    mockProject.findUnique.mockResolvedValue({
      gamePath: "/fake/path/game.html",
      status:   "READY",
      title:    "My Game",
    });
    mockExists.mockReturnValue(true);

    const res = await request(app).get("/games/g1");
    // In test env sendFile will error on the fake path, but it should NOT
    // return our custom "Game not found" HTML — it reaches a different branch.
    expect(res.text).not.toContain("Game not found");
    expect(res.text).not.toContain("hasn't finished building");
  });

  it("returns 404 HTML when project has no gamePath", async () => {
    mockProject.findUnique.mockResolvedValue({
      gamePath: null, status: "BUILDING", title: "Building",
    });
    const res = await request(app).get("/games/g1");
    expect(res.status).toBe(404);
    expect(res.text).toContain("Game not found");
  });

  it("returns 404 when file is missing from disk", async () => {
    mockProject.findUnique.mockResolvedValue({
      gamePath: "/fake/path/game.html", status: "READY", title: "My Game",
    });
    mockExists.mockReturnValue(false);

    const res = await request(app).get("/games/g1");
    expect(res.status).toBe(404);
  });
});
