import { Router, Request } from "express";
import * as fs from "fs";
import * as path from "path";
import multer from "multer";
import { requireAuth } from "../middleware/auth.middleware";
import { thumbPath, bgPath, getBuildsDir } from "../lib/storage";
import { PipelineService } from "../services/pipeline.service";
import { runPipelineDirect } from "../services/pipeline.runner";
import { prisma } from "../lib/prisma";

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = path.join(getBuildsDir(), "uploads");
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${file.originalname.replace(/[^a-z0-9.]/gi, "_")}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    file.mimetype.startsWith("image/") ? cb(null, true) : cb(new Error("Images only")),
});

const router = Router();
/** Express params are typed as `string | string[]`; route params are always strings. */
const param = (req: Request, key: string): string => req.params[key] as string;

/** POST /projects/:id/pipeline/start — kick off the game creation pipeline */
router.post("/:id/pipeline/start", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (project.status !== "PENDING") {
      return res.status(409).json({ error: "Pipeline already started" });
    }

    setImmediate(() =>
      runPipelineDirect(id, project.description).catch(err => {
        console.error(`Pipeline failed for project ${id}:`, err.message);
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

  const id = param(req, "id");
  const interval = setInterval(async () => {
    try {
      const project = await prisma.project.findFirst({
        where: { id, userId: req.userId! },
        select: { status: true, currentStage: true },
      });
      if (!project) { clearInterval(interval); res.end(); return; }

      const newLogs = await prisma.agentLog.findMany({
        where: {
          projectId: id,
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

/** GET /projects/:id/pipeline/background — custom bg first, then DALL-E generated */
router.get("/:id/pipeline/background", async (req, res, next) => {
  try {
    const id = param(req, "id");
    // Check for user-uploaded custom background
    const project = await (prisma.project.findUnique as any)({ where: { id }, select: { customAssets: true } });
    const custom = (project?.customAssets as any)?.bgPath;
    const filePath = (custom && fs.existsSync(custom)) ? custom : bgPath(id);
    if (!fs.existsSync(filePath)) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.sendFile(path.resolve(filePath));
  } catch (err) { next(err); }
});

/** POST /projects/:id/pipeline/upload-asset — upload character or background art */
router.post("/:id/pipeline/upload-asset", requireAuth, upload.single("asset"), async (req, res, next) => {
  try {
    const id  = param(req, "id");
    const type = (req.query.type as string) || "character"; // "character" | "background"
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const project = await (prisma.project.findFirst as any)({ where: { id, userId: req.userId! } });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const API_BASE = process.env.API_URL ?? "http://localhost:3000";
    const existing = (project.customAssets as any) ?? {};

    if (type === "background") {
      const bgUrl = `${API_BASE}/projects/${id}/pipeline/background`;
      await (prisma.project.update as any)({
        where: { id },
        data: { customAssets: { ...existing, bgPath: req.file.path, bgUrl } },
      });
      return res.json({ type: "background", url: bgUrl });
    }

    if (type === "prop") {
      const propUrl = `${API_BASE}/projects/${id}/pipeline/prop`;
      await (prisma.project.update as any)({
        where: { id },
        data: { customAssets: { ...existing, propPath: req.file.path, propUrl } },
      });
      return res.json({ type: "prop", url: propUrl });
    }

    // Default: character
    const charUrl = `${API_BASE}/projects/${id}/pipeline/user-art`;
    await (prisma.project.update as any)({
      where: { id },
      data: {
        userArtPath: req.file.path,
        userArtUrl:  charUrl,
        customAssets: { ...existing, charPath: req.file.path, charUrl },
      },
    });
    return res.json({ type: "character", url: charUrl });
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/prop — serve uploaded prop art */
router.get("/:id/pipeline/prop", async (req, res, next) => {
  try {
    const project = await (prisma.project.findUnique as any)({ where: { id: param(req, "id") }, select: { customAssets: true } });
    const propPath = (project?.customAssets as any)?.propPath;
    if (!propPath || !fs.existsSync(propPath)) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.sendFile(path.resolve(propPath));
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/splash-config — return splash customisation JSON */
router.get("/:id/pipeline/splash-config", requireAuth, async (req, res, next) => {
  try {
    const project = await (prisma.project.findFirst as any)({
      where: { id: param(req, "id"), userId: req.userId! },
      select: { splashConfig: true, title: true },
    });
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json(project.splashConfig ?? {});
  } catch (err) { next(err); }
});

/** PUT /projects/:id/pipeline/splash-config — save splash customisation */
router.put("/:id/pipeline/splash-config", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    const project = await (prisma.project.findFirst as any)({ where: { id, userId: req.userId! } });
    if (!project) return res.status(404).json({ error: "Not found" });
    await (prisma.project.update as any)({ where: { id }, data: { splashConfig: req.body } });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/thumbnail — serve the DALL-E 3 preview image */
router.get("/:id/pipeline/thumbnail", requireAuth, async (req, res, next) => {
  try {
    const p = thumbPath(param(req, "id"));
    if (!fs.existsSync(p)) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(p);
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/play — serve the built game HTML file */
router.get("/:id/pipeline/play", requireAuth, async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: param(req, "id"), userId: req.userId! },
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
    const id = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
      select: { gamePath: true },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });
    const ready = !!project.gamePath && fs.existsSync(project.gamePath);
    res.json({ ready, url: ready ? `/projects/${id}/pipeline/play` : null });
  } catch (err) { next(err); }
});

/** POST /projects/:id/pipeline/rebuild — reset and re-run pipeline for existing project */
router.post("/:id/pipeline/rebuild", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
      select: { id: true, description: true, status: true },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Reset project state so the SSE stream restarts from stage 0
    await prisma.project.update({
      where: { id },
      data: { status: "BUILDING", currentStage: 0, gamePath: null },
    });

    setImmediate(() =>
      runPipelineDirect(id, project.description).catch(err => {
        console.error(`Rebuild failed for ${id}:`, err.message);
      })
    );

    res.json({ status: "rebuilding" });
  } catch (err) { next(err); }
});

/** POST /projects/:id/publish — submit game to app stores */
router.post("/:id/publish", requireAuth, async (req, res, next) => {
  try {
    const { platform } = req.body;
    if (!["ios", "android", "both"].includes(platform)) {
      throw Object.assign(new Error("platform must be ios | android | both"), { status: 400 });
    }
    const jobId = await PipelineService.publish(req.userId!, param(req, "id"), platform);
    res.json({ jobId });
  } catch (err) { next(err); }
});

/** POST /projects/:id/pipeline/upload-art — store user-provided character art */
router.post("/:id/pipeline/upload-art", requireAuth, upload.single("art"), async (req, res, next) => {
  try {
    const id = param(req, "id");
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const project = await prisma.project.findFirst({ where: { id, userId: req.userId! } });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const API_BASE = process.env.API_URL ?? "http://localhost:3000";
    const artUrl   = `${API_BASE}/projects/${id}/pipeline/user-art`;

    // Store the file path in project metadata
    await prisma.project.update({
      where: { id },
      data: { userArtPath: req.file.path, userArtUrl: artUrl } as any,
    });

    res.json({ url: artUrl, filename: req.file.filename });
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/user-art — serve uploaded art file */
router.get("/:id/pipeline/user-art", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
      select: { userArtPath: true } as any,
    });
    const artPath = (project as any)?.userArtPath;
    if (!artPath || !fs.existsSync(artPath))
      return res.status(404).json({ error: "No art uploaded" });
    res.sendFile(path.resolve(artPath));
  } catch (err) { next(err); }
});

export { router as pipelineRouter };
