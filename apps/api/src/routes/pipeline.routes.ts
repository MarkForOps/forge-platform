import { Router } from "express";
import * as fs from "fs";
import * as path from "path";
import { requireAuth } from "../middleware/auth.middleware";
import { PipelineService } from "../services/pipeline.service";
import { runPipelineDirect } from "../services/pipeline.runner";
import { prisma } from "../lib/prisma";

const router = Router();

/** POST /projects/:id/pipeline/start — kick off the game creation pipeline */
router.post("/:id/pipeline/start", requireAuth, async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, userId: req.userId! },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (project.status !== "PENDING") {
      return res.status(409).json({ error: "Pipeline already started" });
    }

    // Run pipeline directly in-process (fire-and-forget, no Redis needed).
    // BullMQ/Redis can be added later for production scale.
    setImmediate(() =>
      runPipelineDirect(req.params.id, project.description).catch(err => {
        console.error(`Pipeline failed for project ${req.params.id}:`, err.message);
      })
    );

    res.json({ jobId: "direct", status: "running" });
  } catch (err) { next(err); }
});

const STAGE_NAMES: Record<number, string> = {
  0: "Starting...", 1: "Game Design", 2: "Asset Generation",
  3: "Game Engine", 4: "QA & Testing", 5: "Build",
  6: "Publishing", 7: "Monetization",
};

/**
 * GET /projects/:id/pipeline/status — SSE stream.
 * Reads live from DB every 2s. Sends stage, progress, and latest log line.
 * Works with or without Redis/BullMQ.
 */
router.get("/:id/pipeline/status", requireAuth, async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: object) => {
    try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch {}
  };

  let lastLogId: string | undefined;

  const interval = setInterval(async () => {
    try {
      const project = await prisma.project.findFirst({
        where: { id: req.params.id, userId: req.userId! },
        select: { status: true, currentStage: true },
      });
      if (!project) { clearInterval(interval); res.end(); return; }

      // Fetch any new agent log entries since last poll
      const newLogs = await prisma.agentLog.findMany({
        where: {
          projectId: req.params.id,
          ...(lastLogId ? { id: { gt: lastLogId } } : {}),
        },
        orderBy: { createdAt: "asc" },
        take: 5,
        select: { id: true, agentName: true, stage: true, output: true, durationMs: true, success: true },
      });
      if (newLogs.length > 0) lastLogId = newLogs[newLogs.length - 1].id;

      const isDone = project.status === "READY" || project.status === "FAILED";

      send({
        stage: isDone ? (project.status === "READY" ? "complete" : "error") : STAGE_NAMES[project.currentStage],
        currentStage: project.currentStage,
        totalStages: 7,
        status: project.status,
        progress: Math.round((project.currentStage / 7) * 100),
        logs: newLogs.map(l => ({
          agentName: l.agentName,
          stage: l.stage,
          success: l.success,
          durationMs: l.durationMs,
          preview: l.output.slice(0, 200),
        })),
      });

      if (isDone) { clearInterval(interval); setTimeout(() => res.end(), 500); }
    } catch { clearInterval(interval); res.end(); }
  }, 2000);

  req.on("close", () => clearInterval(interval));
});

/** GET /projects/:id/pipeline/background — serve the DALL-E 3 background scene image */
router.get("/:id/pipeline/background", async (req, res, next) => {
  try {
    const outDir  = path.resolve(process.cwd(), "..", "..", "game-builds");
    const imgPath = path.join(outDir, `${req.params.id}-bg.png`);
    if (!fs.existsSync(imgPath)) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(imgPath);
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/thumbnail — serve the DALL-E 3 preview image */
router.get("/:id/pipeline/thumbnail", requireAuth, async (req, res, next) => {
  try {
    const outDir  = path.resolve(process.cwd(), "..", "..", "game-builds");
    const imgPath = path.join(outDir, `${req.params.id}-thumb.png`);
    if (!fs.existsSync(imgPath)) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(imgPath);
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/play — serve the built game HTML file */
router.get("/:id/pipeline/play", requireAuth, async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, userId: req.userId! },
      select: { gamePath: true, status: true },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!project.gamePath) return res.status(404).json({ error: "Game not built yet" });
    if (!fs.existsSync(project.gamePath)) {
      return res.status(404).json({ error: "Game file missing — please rebuild" });
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.sendFile(project.gamePath);
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/play-url — return the play URL for the frontend */
router.get("/:id/pipeline/play-url", requireAuth, async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, userId: req.userId! },
      select: { gamePath: true },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });
    const ready = !!project.gamePath && fs.existsSync(project.gamePath);
    res.json({ ready, url: ready ? `/projects/${req.params.id}/pipeline/play` : null });
  } catch (err) { next(err); }
});

/** POST /projects/:id/publish — submit game to app stores */
router.post("/:id/publish", requireAuth, async (req, res, next) => {
  try {
    const { platform } = req.body;
    if (!["ios", "android", "both"].includes(platform)) {
      throw Object.assign(new Error("platform must be ios | android | both"), { status: 400 });
    }
    const jobId = await PipelineService.publish(req.userId!, req.params.id, platform);
    res.json({ jobId });
  } catch (err) { next(err); }
});

export { router as pipelineRouter };
