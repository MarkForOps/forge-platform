import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { PipelineService } from "../services/pipeline.service";

const router = Router();

/** POST /projects/:id/pipeline/start — kick off the game creation pipeline */
router.post("/:id/pipeline/start", requireAuth, async (req, res, next) => {
  try {
    const jobId = await PipelineService.start(req.userId!, req.params.id);
    res.json({ jobId, status: "queued" });
  } catch (err) { next(err); }
});

/**
 * GET /projects/:id/pipeline/status — SSE stream for real-time pipeline progress.
 * Sends a JSON event every 2 seconds until pipeline is complete or errored.
 */
router.get("/:id/pipeline/status", requireAuth, async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  const interval = setInterval(async () => {
    try {
      const status = await PipelineService.getStatus(req.params.id);
      send(status);
      if (status.stage === "complete" || status.stage === "error") {
        clearInterval(interval);
        res.end();
      }
    } catch {
      clearInterval(interval);
      res.end();
    }
  }, 2000);

  req.on("close", () => clearInterval(interval));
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
