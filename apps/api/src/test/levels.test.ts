import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../lib/prisma", () => ({
  prisma: {
    level: {
      findMany:   vi.fn(),
      findUnique: vi.fn(),
      count:      vi.fn(),
      create:     vi.fn(),
      update:     vi.fn(),
      delete:     vi.fn(),
    },
  },
}));

vi.mock("../middleware/auth.middleware", () => ({
  requireAuth: (_req: any, _res: any, next: any) => { _req.userId = "test-user-id"; next(); },
}));

import { prisma }    from "../lib/prisma";
import { createApp } from "../app";

const app    = createApp();
const mockLv = prisma.level as any;

const PROJ_ID  = "proj-abc";
const LVL_ID   = "lvl-xyz";
const BASE_URL = `/projects/${PROJ_ID}/levels`;

const fakeLevel = {
  id: LVL_ID, projectId: PROJ_ID, name: "Level 1",
  width: 20, height: 15, tileSize: 32,
  tiles: Array.from({ length: 15 }, () => Array(20).fill(0)),
  entities: [], createdAt: new Date(), updatedAt: new Date(),
};

beforeEach(() => vi.clearAllMocks());

describe("GET /projects/:projectId/levels", () => {
  it("returns a list of levels for the project", async () => {
    mockLv.findMany.mockResolvedValue([{ id: LVL_ID, name: "Level 1", width: 20, height: 15, createdAt: new Date() }]);

    const res = await request(app).get(BASE_URL);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe("Level 1");
  });

  it("returns empty array when no levels exist", async () => {
    mockLv.findMany.mockResolvedValue([]);
    const res = await request(app).get(BASE_URL);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });
});

describe("POST /projects/:projectId/levels", () => {
  it("creates a blank level with default grid", async () => {
    mockLv.count.mockResolvedValue(0);
    mockLv.create.mockResolvedValue(fakeLevel);

    const res = await request(app)
      .post(BASE_URL)
      .send({ name: "Level 1", width: 20, height: 15 });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Level 1");
    expect(res.body.tiles).toHaveLength(15);
    expect(mockLv.create).toHaveBeenCalledOnce();

    const callData = mockLv.create.mock.calls[0][0].data;
    expect(callData.projectId).toBe(PROJ_ID);
    expect(callData.tiles[0]).toHaveLength(20); // width
  });
});

describe("GET /projects/:projectId/levels/:levelId", () => {
  it("returns the level when it belongs to the project", async () => {
    mockLv.findUnique.mockResolvedValue(fakeLevel);

    const res = await request(app).get(`${BASE_URL}/${LVL_ID}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(LVL_ID);
  });

  it("returns 404 when level belongs to a different project", async () => {
    mockLv.findUnique.mockResolvedValue({ ...fakeLevel, projectId: "other-project" });

    const res = await request(app).get(`${BASE_URL}/${LVL_ID}`);
    expect(res.status).toBe(404);
  });

  it("returns 404 when level doesn't exist", async () => {
    mockLv.findUnique.mockResolvedValue(null);

    const res = await request(app).get(`${BASE_URL}/nonexistent`);
    expect(res.status).toBe(404);
  });
});

describe("PUT /projects/:projectId/levels/:levelId", () => {
  it("updates tiles and entities", async () => {
    const updatedTiles = Array.from({ length: 15 }, () => Array(20).fill(1));
    mockLv.update.mockResolvedValue({ ...fakeLevel, tiles: updatedTiles });

    const res = await request(app)
      .put(`${BASE_URL}/${LVL_ID}`)
      .send({ tiles: updatedTiles, entities: [] });

    expect(res.status).toBe(200);
    expect(res.body.tiles[0][0]).toBe(1);
    expect(mockLv.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: LVL_ID },
    }));
  });
});

describe("DELETE /projects/:projectId/levels/:levelId", () => {
  it("deletes the level and returns 204", async () => {
    mockLv.delete.mockResolvedValue({});

    const res = await request(app).delete(`${BASE_URL}/${LVL_ID}`);
    expect(res.status).toBe(204);
    expect(mockLv.delete).toHaveBeenCalledWith({ where: { id: LVL_ID } });
  });
});
