import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

/** POST /analytics/events — in-game telemetry (no auth, called from game iframe) */
router.post("/events", async (req, res) => {
  try {
    const { projectId, event, data } = req.body;
    if (!projectId || !event) return res.status(400).json({ error: "projectId and event required" });
    // Look up the project's owner so the FK constraint is satisfied
    const project = await prisma.project.findUnique({
      where: { id: projectId }, select: { userId: true },
    });
    if (!project) return res.status(202).end(); // project gone — silently drop

    await prisma.agentLog.create({
      data: {
        projectId,
        userId:    project.userId,
        agentName: "analytics",
        stage:     -2,
        output:    JSON.stringify({ event, data: data ?? {}, ts: Date.now() }),
        tokensUsed: 0,
        durationMs: 0,
        success:   true,
      },
    });
    res.status(202).end();
  } catch { res.status(202).end(); } // always 202 — non-blocking
});

/** GET /analytics/summary — aggregated stats for the authenticated user */
router.get("/summary", requireAuth, async (req, res, next) => {
  try {
    const userId = req.userId!;

    const [projects, logs] = await Promise.all([
      prisma.project.findMany({
        where: { userId },
        select: { id: true, status: true, createdAt: true, title: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.agentLog.findMany({
        where: { userId, stage: { gte: 1 } },
        select: { stage: true, agentName: true, tokensUsed: true, durationMs: true, success: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
    ]);

    const total      = projects.length;
    const ready      = projects.filter(p => p.status === "READY" || p.status === "PUBLISHED").length;
    const building   = projects.filter(p => p.status === "BUILDING").length;
    const failed     = projects.filter(p => p.status === "FAILED").length;
    const totalTokens = logs.reduce((s, l) => s + (l.tokensUsed ?? 0), 0);

    // Per-stage averages
    const stageMap: Record<number, { totalMs: number; totalTokens: number; count: number; name: string }> = {};
    for (const l of logs) {
      if (l.stage < 1) continue;
      if (!stageMap[l.stage]) stageMap[l.stage] = { totalMs: 0, totalTokens: 0, count: 0, name: l.agentName };
      stageMap[l.stage].totalMs     += l.durationMs ?? 0;
      stageMap[l.stage].totalTokens += l.tokensUsed ?? 0;
      stageMap[l.stage].count++;
    }
    const stageStats = Object.entries(stageMap).map(([stage, v]) => ({
      stage: Number(stage),
      name: v.name,
      avgDurationMs: Math.round(v.totalMs / v.count),
      avgTokens:     Math.round(v.totalTokens / v.count),
      runs:          v.count,
    })).sort((a, b) => a.stage - b.stage);

    // Recent activity (last 10 completed builds)
    const recentBuilds = projects
      .filter(p => p.status === "READY")
      .slice(0, 10)
      .map(p => ({ id: p.id, title: p.title, builtAt: p.createdAt }));

    res.json({ total, ready, building, failed, totalTokens, stageStats, recentBuilds });
  } catch (err) { next(err); }
});

export { router as analyticsRouter };
