/**
 * Spec 22 — Live Content System
 * Lets designers publish level/config updates that players receive at next launch,
 * without requiring a new game build or store submission.
 */
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

/** GET /content/:projectId — public, called by the game on launch */
router.get("/:projectId", async (req, res) => {
  try {
    const content = await (prisma.liveContent.findFirst as any)({
      where: { projectId: req.params.projectId, isActive: true },
      orderBy: { version: "desc" },
      select: { version: true, publishedAt: true, levels: true, config: true, assetManifest: true, strings: true },
    });

    if (!content) return res.status(404).json({ error: "Content not published yet" });

    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
    res.setHeader("ETag", `"${content.version}"`);
    if (req.headers["if-none-match"] === `"${content.version}"`) return res.status(304).end();

    res.json(content);
  } catch { res.status(500).json({ error: "Failed to fetch content" }); }
});

/** GET /content/:projectId/status — auth, Studio polling */
router.get("/:projectId/status", requireAuth, async (req, res, next) => {
  try {
    const live = await (prisma.liveContent.findFirst as any)({
      where: { projectId: req.params.projectId, isActive: true },
      orderBy: { version: "desc" },
      select: { version: true, publishedAt: true },
    });
    res.json({ live: live ?? null });
  } catch (err) { next(err); }
});

/** GET /content/:projectId/draft — auth */
router.get("/:projectId/draft", requireAuth, async (req, res, next) => {
  try {
    const draft = await (prisma.contentDraft.findUnique as any)({ where: { projectId: req.params.projectId } });
    res.json({ draft: draft ?? null });
  } catch (err) { next(err); }
});

/** PUT /content/:projectId/draft — auto-save from Studio */
router.put("/:projectId/draft", requireAuth, async (req, res, next) => {
  try {
    const { levels, config, assetManifest, strings } = req.body;
    const draft = await (prisma.contentDraft.upsert as any)({
      where: { projectId: req.params.projectId },
      create: {
        projectId: req.params.projectId,
        levels: levels ?? [],
        config: config ?? {},
        assetManifest: assetManifest ?? {},
        strings: strings ?? {},
        lastEditedBy: req.userId!,
      },
      update: {
        ...(levels        !== undefined && { levels }),
        ...(config        !== undefined && { config }),
        ...(assetManifest !== undefined && { assetManifest }),
        ...(strings       !== undefined && { strings }),
        lastEditedBy: req.userId!,
      },
    });
    res.json({ draft });
  } catch (err) { next(err); }
});

/** POST /content/:projectId/publish — promote draft to live */
router.post("/:projectId/publish", requireAuth, async (req, res, next) => {
  try {
    const draft = await (prisma.contentDraft.findUnique as any)({ where: { projectId: req.params.projectId } });
    if (!draft) return res.status(400).json({ error: "No draft to publish. Save a draft first." });

    const current = await (prisma.liveContent.findFirst as any)({
      where: { projectId: req.params.projectId, isActive: true },
      orderBy: { version: "desc" },
    });
    const nextVersion = (current?.version ?? 0) + 1;

    if (current) {
      await (prisma.liveContent.update as any)({ where: { id: current.id }, data: { isActive: false } });
    }

    const published = await (prisma.liveContent.create as any)({
      data: {
        projectId: req.params.projectId,
        version: nextVersion,
        publishedBy: req.userId!,
        levels: draft.levels,
        config: draft.config,
        assetManifest: draft.assetManifest,
        strings: draft.strings,
        isActive: true,
      },
    });

    res.json({ version: published.version, publishedAt: published.publishedAt });
  } catch (err) { next(err); }
});

/** POST /content/:projectId/publish-current — build draft from live DB state + publish */
router.post("/:projectId/publish-current", requireAuth, async (req, res, next) => {
  try {
    const projectId = req.params.projectId;
    const project = await (prisma.project.findFirst as any)({
      where: { id: projectId, userId: req.userId! },
      select: { id: true, scoringConfig: true, customAssets: true, splashConfig: true, title: true },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const levels = await (prisma.level.findMany as any)({
      where: { projectId },
      select: { id: true, name: true, width: true, height: true, tileSize: true, tiles: true, entities: true, sortOrder: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    const API_BASE = process.env.API_URL ?? "http://localhost:3000";
    const assetManifest = {
      background: `${API_BASE}/projects/${projectId}/pipeline/background`,
      ...(project.customAssets?.sprites ?? {}),
    };

    const draft = await (prisma.contentDraft.upsert as any)({
      where: { projectId },
      create: { projectId, levels, config: project.scoringConfig ?? {}, assetManifest, strings: { title: project.title }, lastEditedBy: req.userId! },
      update: { levels, config: project.scoringConfig ?? {}, assetManifest, strings: { title: project.title }, lastEditedBy: req.userId! },
    });

    const current = await (prisma.liveContent.findFirst as any)({ where: { projectId, isActive: true }, orderBy: { version: "desc" } });
    if (current) await (prisma.liveContent.update as any)({ where: { id: current.id }, data: { isActive: false } });

    const published = await (prisma.liveContent.create as any)({
      data: {
        projectId, version: (current?.version ?? 0) + 1,
        publishedBy: req.userId!, isActive: true,
        levels: draft.levels, config: draft.config, assetManifest: draft.assetManifest, strings: draft.strings,
      },
    });

    res.json({ version: published.version, publishedAt: published.publishedAt });
  } catch (err) { next(err); }
});

export { router as contentRouter };
