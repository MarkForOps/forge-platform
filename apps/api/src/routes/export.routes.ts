/**
 * Export routes — Capacitor scaffold download.
 *
 * GET /projects/:id/export/native
 *   — streams a Capacitor 6 project ZIP wrapping the built game HTML.
 *     Supports both Android and iOS (user runs `cap add android` / `cap add ios` locally).
 *
 * GET /projects/:id/export/status
 *   — returns whether the project has a built game ready to export.
 */
import { Router }             from "express";
import * as fs                from "fs";
import * as path              from "path";
import { requireAuth }        from "../middleware/auth.middleware";
import { prisma }             from "../lib/prisma";
import { getBuildsDir, gameHtmlPath } from "../lib/storage";
import { streamCapacitorExport }      from "../services/export.service";

const router = Router();

/** Helper: safely read a route param. */
function param(req: any, key: string): string {
  return (req.params as Record<string, string>)[key] ?? "";
}

/** Check whether a game HTML exists for this project (Vite or legacy). */
function gameExists(projectId: string): boolean {
  const vitePath   = path.join(getBuildsDir(), "projects", projectId, "game", "dist", "index.html");
  const legacyPath = gameHtmlPath(projectId);
  return fs.existsSync(vitePath) || fs.existsSync(legacyPath);
}

/** GET /projects/:id/export/status — is a built game available? */
router.get("/:id/export/status", requireAuth, async (req, res, next) => {
  try {
    const id      = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
      select: { id: true, title: true } as any,
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const ready = gameExists(id);
    return res.json({ ready, projectId: id });
  } catch (err) { next(err); }
});

/**
 * GET /projects/:id/export/native
 * Streams a ZIP containing the Capacitor scaffold + built game HTML.
 * The ZIP is generated on the fly — no temp file written to disk.
 */
router.get("/:id/export/native", requireAuth, async (req, res, next) => {
  try {
    const id      = param(req, "id");
    const project = await prisma.project.findFirst({
      where: { id, userId: req.userId! },
      select: { id: true, title: true } as any,
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    if (!gameExists(id)) {
      return res.status(409).json({
        error: "Game not built yet. Rebuild the project in Forge Studio first.",
      });
    }

    const title = (project as any).title ?? "My Game";
    const slug  = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-game";
    const filename = `${slug}-native.zip`;

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");

    await streamCapacitorExport({ projectId: id, title }, res);
  } catch (err) { next(err); }
});

export { router as exportRouter };
