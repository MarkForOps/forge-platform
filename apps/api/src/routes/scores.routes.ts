import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

/** POST /scores/:projectId — submit a score (no auth required so the game iframe can call it) */
router.post("/:projectId", async (req, res, next) => {
  try {
    const { playerName, score } = req.body;
    if (typeof score !== "number" || score < 0) {
      return res.status(400).json({ error: "score must be a non-negative number" });
    }
    const name = (typeof playerName === "string" && playerName.trim())
      ? playerName.trim().slice(0, 32)
      : "Anonymous";

    // Upsert: keep the player's personal best
    const existing = await prisma.scoreEntry.findFirst({
      where: { projectId: req.params.projectId, playerName: name },
    });

    if (existing) {
      if (score > existing.score) {
        await prisma.scoreEntry.update({ where: { id: existing.id }, data: { score } });
      }
      return res.json({ recorded: score > existing.score, best: Math.max(score, existing.score) });
    }

    await prisma.scoreEntry.create({
      data: { projectId: req.params.projectId, playerName: name, score },
    });
    res.status(201).json({ recorded: true, best: score });
  } catch (err) { next(err); }
});

/** GET /scores/:projectId — top 10 leaderboard */
router.get("/:projectId", async (req, res, next) => {
  try {
    const entries = await prisma.scoreEntry.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { score: "desc" },
      take: 10,
      select: { playerName: true, score: true, createdAt: true },
    });
    res.json(entries);
  } catch (err) { next(err); }
});

export { router as scoresRouter };
