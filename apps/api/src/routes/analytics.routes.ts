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

/**
 * POST /analytics/performance — in-game FPS telemetry (Spec 33)
 * Called every 60 s from the game's PerformanceMonitor.
 * No auth — called from game iframe; low-trust, non-blocking.
 */
router.post("/performance", async (req, res) => {
  try {
    const { projectId, avgFps, p5Fps, deviceModel, sampleCount } = req.body;
    if (!projectId) return res.status(202).end();
    // Verify project exists
    const project = await prisma.project.findUnique({
      where: { id: projectId }, select: { id: true },
    });
    if (!project) return res.status(202).end();

    await prisma.performanceReport.create({
      data: {
        projectId,
        avgFps:      Math.round(avgFps  ?? 60),
        p5Fps:       Math.round(p5Fps   ?? 60),
        deviceModel: (deviceModel ?? "unknown").slice(0, 200),
        sampleCount: sampleCount ?? 0,
      },
    });
    res.status(202).end();
  } catch { res.status(202).end(); }
});

/**
 * GET /analytics/monitoring/:projectId — aggregated health for Studio widget (Spec 33)
 */
router.get("/monitoring/:projectId", requireAuth, async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId);
    const userId    = String(req.userId);
    // Verify ownership
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId },
      select: { id: true },
    });
    if (!project) return res.status(404).json({ error: "Not found" });

    const since = new Date(Date.now() - 7 * 86_400_000); // last 7 days
    const reports = await prisma.performanceReport.findMany({
      where: { projectId, reportedAt: { gte: since } },
      orderBy: { reportedAt: "desc" },
      take: 200,
    });

    if (reports.length === 0) {
      return res.json({ errorRate: 0, avgFps: 60, worstDevices: [], hasData: false });
    }

    const avgFps = Math.round(reports.reduce((s: number, r: { avgFps: number }) => s + r.avgFps, 0) / reports.length);

    // Worst devices = those with p5Fps < 30, grouped by model
    const deviceMap = new Map<string, number[]>();
    for (const r of reports) {
      const arr = deviceMap.get(r.deviceModel) ?? [];
      arr.push(r.p5Fps);
      deviceMap.set(r.deviceModel, arr);
    }
    const worstDevices = [...deviceMap.entries()]
      .map(([model, fps]) => ({ model, p5Fps: Math.round(fps.reduce((a: number, b: number) => a + b, 0) / fps.length) }))
      .filter((d: { p5Fps: number }) => d.p5Fps < 30)
      .sort((a: { p5Fps: number }, b: { p5Fps: number }) => a.p5Fps - b.p5Fps)
      .slice(0, 5);

    // Low-FPS reports as rough proxy for error rate
    const badReports = reports.filter((r: { p5Fps: number }) => r.p5Fps < 20).length;
    const errorRate  = reports.length > 0 ? (badReports / reports.length) * 100 : 0;

    res.json({ errorRate: Math.round(errorRate * 10) / 10, avgFps, worstDevices, hasData: true });
  } catch (err) { next(err); }
});

export { router as analyticsRouter };
