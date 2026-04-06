/**
 * Store asset routes — Spec 24.
 *
 * POST /projects/:id/store/generate         — generate all marketing assets
 * GET  /projects/:id/store/screenshots/:file — serve a screenshot PNG
 * GET  /projects/:id/store/icons/:file       — serve an icon PNG
 * GET  /projects/:id/store/video-guide       — return production guide markdown
 * GET  /projects/:id/store/status            — check what's been generated
 */
import { Router } from "express";
import * as fs from "fs";
import * as path from "path";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";
import { getBuildsDir } from "../lib/storage";
import { generateStoreAssets } from "../services/screenshots.service";

const router = Router();

/** Helper: safely get a route param. */
function param(req: any, key: string): string {
  return (req.params as Record<string, string>)[key] ?? "";
}

/** GET /projects/:id/store/status — list what has already been generated */
router.get("/:id/store/status", requireAuth, async (req, res, next) => {
  try {
    const id    = param(req, "id");
    const ssDir = path.join(getBuildsDir(), "store", id, "screenshots");
    const icnDir = path.join(getBuildsDir(), "store", id, "icons");
    const API_BASE = process.env.API_URL ?? "http://localhost:3000";

    if (!fs.existsSync(ssDir)) {
      return res.json({ generated: false, screenshots: [], icons: [] });
    }

    const screenshots = fs.readdirSync(ssDir)
      .filter(f => f.endsWith(".png"))
      .map(f => ({
        filename: f,
        url: `${API_BASE}/projects/${id}/store/screenshots/${f}`,
      }));

    const icons = fs.existsSync(icnDir)
      ? fs.readdirSync(icnDir).filter(f => f.endsWith(".png")).map(f => ({
          filename: f,
          url: `${API_BASE}/projects/${id}/store/icons/${f}`,
        }))
      : [];

    return res.json({ generated: screenshots.length > 0, screenshots, icons });
  } catch (err) { next(err); }
});

/** POST /projects/:id/store/generate — generate all marketing screenshots + icons */
router.post("/:id/store/generate", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
      select: { gdd: true, title: true } as any,
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Parse GDD (may be a JSON string or null)
    let gdd: Record<string, any> = {};
    try {
      const raw = (project as any).gdd;
      gdd = typeof raw === "string" ? JSON.parse(raw) : (raw ?? {});
    } catch { /* use defaults */ }

    // Fallback title from project row
    if (!gdd.title) gdd.title = (project as any).title ?? "My Game";

    const API_BASE = process.env.API_URL ?? "http://localhost:3000";
    const result   = await generateStoreAssets(id, gdd, API_BASE);

    return res.json({
      ok: true,
      screenshotCount: result.screenshots.length,
      iconCount: result.icons.length,
      screenshots: result.screenshots.map(s => ({ slot: s.slot, size: s.size, label: s.label, url: s.url })),
      icons: result.icons.map(i => ({ size: i.size, url: i.url })),
    });
  } catch (err) { next(err); }
});

/** GET /projects/:id/store/screenshots/:file — serve a screenshot PNG */
router.get("/:id/store/screenshots/:file", async (req, res, next) => {
  try {
    const id   = param(req, "id");
    const file = (req.params as any).file as string;
    if (!/^[\w\-.]+\.png$/i.test(file)) return res.status(400).end();
    const filePath = path.join(getBuildsDir(), "store", id, "screenshots", file);
    if (!fs.existsSync(filePath)) return res.status(404).end();
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.sendFile(path.resolve(filePath));
  } catch (err) { next(err); }
});

/** GET /projects/:id/store/icons/:file — serve an icon PNG */
router.get("/:id/store/icons/:file", async (req, res, next) => {
  try {
    const id   = param(req, "id");
    const file = (req.params as any).file as string;
    if (!/^[\w\-.]+\.png$/i.test(file)) return res.status(400).end();
    const filePath = path.join(getBuildsDir(), "store", id, "icons", file);
    if (!fs.existsSync(filePath)) return res.status(404).end();
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.sendFile(path.resolve(filePath));
  } catch (err) { next(err); }
});

/** GET /projects/:id/store/video-guide — return video production guide markdown */
router.get("/:id/store/video-guide", requireAuth, async (req, res, next) => {
  try {
    const id       = param(req, "id");
    const guidePath = path.join(getBuildsDir(), "store", id, "video", "production-guide.md");
    if (!fs.existsSync(guidePath)) return res.status(404).json({ error: "Not generated yet" });
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(fs.readFileSync(guidePath, "utf-8"));
  } catch (err) { next(err); }
});

export { router as storeRouter };
