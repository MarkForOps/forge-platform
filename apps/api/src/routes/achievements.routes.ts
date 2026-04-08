import { Router, type Request, type Response } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const achievementsRouter = Router();

/** GET /achievements/:projectId — list achievement definitions (public, called by game) */
achievementsRouter.get("/:projectId", async (req: Request, res: Response) => {
  const achievements = await prisma.achievement.findMany({
    where: { projectId: req.params.projectId as string },
    orderBy: { points: "desc" },
  });
  res.json({ achievements });
});

/** POST /achievements/:projectId — designer creates a new achievement */
achievementsRouter.post("/:projectId", requireAuth, async (req: Request, res: Response) => {
  const { name, description, icon, condition, threshold, points } = req.body as {
    name: string; description: string; icon?: string;
    condition: string; threshold?: number; points?: number;
  };
  const achievement = await prisma.achievement.create({
    data: {
      projectId: req.params.projectId as string,
      name, description,
      icon: icon ?? "🏆",
      condition,
      threshold: threshold ?? 1,
      points: points ?? 10,
    },
  });
  res.status(201).json({ achievement });
});

/** DELETE /achievements/:projectId/:achievementId */
achievementsRouter.delete("/:projectId/:achievementId", requireAuth, async (req: Request, res: Response) => {
  await prisma.achievement.delete({ where: { id: req.params.achievementId as string } });
  res.json({ success: true });
});

/** POST /achievements/:projectId/unlock — game calls this when condition is met */
achievementsRouter.post("/:projectId/unlock", async (req: Request, res: Response) => {
  const { achievementId, playerId } = req.body as { achievementId?: string; playerId?: string };
  if (!achievementId || !playerId) {
    res.status(400).json({ error: "achievementId and playerId required" });
    return;
  }
  // Idempotent — silently ignore duplicates
  try {
    const earned = await prisma.playerAchievement.create({
      data: { achievementId, playerId },
      include: { achievement: { select: { name: true, icon: true, points: true } } },
    });
    res.status(201).json({ earned: true, achievement: earned.achievement });
  } catch {
    // Unique constraint = already unlocked
    res.json({ earned: false, message: "Already unlocked" });
  }
});

/** GET /achievements/:projectId/player/:playerId — earned badges for a player */
achievementsRouter.get("/:projectId/player/:playerId", async (req: Request, res: Response) => {
  const earned = await prisma.playerAchievement.findMany({
    where: {
      playerId: req.params.playerId as string,
      achievement: { projectId: req.params.projectId as string },
    },
    include: { achievement: true },
    orderBy: { earnedAt: "desc" },
  });
  res.json({ earned });
});

/** GET /achievements/:projectId/stats — designer view: unlock rates */
achievementsRouter.get("/:projectId/stats", requireAuth, async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const [achievements, counts] = await Promise.all([
    prisma.achievement.findMany({ where: { projectId }, orderBy: { points: "desc" } }),
    prisma.playerAchievement.groupBy({
      by: ["achievementId"],
      where: { achievement: { projectId } },
      _count: true,
    }),
  ]);
  const countMap = Object.fromEntries(counts.map(c => [c.achievementId, c._count]));
  res.json({ achievements: achievements.map(a => ({ ...a, earnCount: countMap[a.id] ?? 0 })) });
});
