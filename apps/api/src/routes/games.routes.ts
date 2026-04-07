/**
 * Public game routes — no authentication required.
 * These let anyone play and share a published game.
 */
import { Router } from "express";
import * as fs from "fs";
import { prisma } from "../lib/prisma";

const router = Router();

/** GET /games/:id — serve the playable game HTML (public, no auth) */
router.get("/:id", async (req, res, next) => {
  try {
    const idOrSlug = req.params.id;
    const project = await (prisma.project.findFirst as any)({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      select: { gamePath: true, status: true, title: true },
    });

    if (!project || !["READY", "PUBLISHED"].includes(project.status ?? "")) {
      return res.status(404).send(`
        <!DOCTYPE html><html><head><meta charset="utf-8">
        <title>Game not found</title>
        <style>body{background:#0f0f1a;color:#fff;font-family:system-ui;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;}</style>
        </head><body><div style="text-align:center"><h2>Game not found</h2>
        <p style="color:#6b7280">This game doesn't exist or hasn't finished building yet.</p></div></body></html>
      `);
    }

    if (!project.gamePath || !fs.existsSync(project.gamePath)) {
      return res.status(404).send("Game file missing — please rebuild.");
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Frame-Options", "ALLOWALL");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.sendFile(project.gamePath);
  } catch (err) { next(err); }
});

/** GET /games/:id/levels — all level tile data for this game (no auth, called by the game at runtime) */
router.get("/:id/levels", async (req, res, next) => {
  try {
    const { prisma: db } = await import("../lib/prisma");
    const levels = await db.level.findMany({
      where: { projectId: req.params.id },
      select: { id: true, name: true, width: true, height: true, tileSize: true, tiles: true, entities: true, levelType: true, cinematicUrl: true },
      orderBy: { createdAt: "asc" },
    });
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.json(levels);
  } catch (err) { next(err); }
});

/** GET /games/:id/meta — public game metadata (for share page) */
router.get("/:id/meta", async (req, res, next) => {
  try {
    const idOrSlug = req.params.id;
    const project = await (prisma.project.findFirst as any)({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      select: { id: true, title: true, description: true, status: true, createdAt: true, slug: true },
    });

    if (!project || !["READY", "PUBLISHED"].includes(project.status ?? "")) {
      return res.status(404).json({ error: "Not found" });
    }

    const topScores = await prisma.scoreEntry.findMany({
      where: { projectId: req.params.id },
      orderBy: { score: "desc" },
      take: 5,
      select: { playerName: true, score: true },
    });

    // Provide an OG image URL — background image if it exists (public route, no auth)
    const API_BASE  = process.env.API_URL ?? "http://localhost:3000";
    const ogImageUrl = `${API_BASE}/projects/${req.params.id}/pipeline/background`;

    res.json({ ...project, topScores, ogImageUrl });
  } catch (err) { next(err); }
});

export { router as gamesRouter };
