import { Router, Request } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { ProjectService } from "../services/project.service";
import { prisma } from "../lib/prisma";

const router = Router();
const param = (req: Request, key: string): string => req.params[key] as string;

/** GET /projects — list all projects for authenticated user */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const projects = await ProjectService.list(req.userId!);
    res.json({ projects });
  } catch (err) { next(err); }
});

/** POST /projects — create a new project from a description */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { description } = req.body;
    if (!description || description.trim().length < 20) {
      throw Object.assign(new Error("Description must be at least 20 characters"), { status: 400 });
    }
    const project = await ProjectService.create(req.userId!, description.trim());
    res.status(201).json({ project });
  } catch (err) { next(err); }
});

/** GET /projects/:id — get a single project */
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const project = await ProjectService.get(req.userId!, param(req, "id"));
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json({ project });
  } catch (err) { next(err); }
});

/** PATCH /projects/:id — update title and/or description */
router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const { title, description } = req.body;
    if (!title && !description) return res.status(400).json({ error: "title or description required" });

    const { prisma } = await import("../lib/prisma");
    const project = await prisma.project.findFirst({
      where: { id: param(req, "id"), userId: req.userId! },
    });
    if (!project) return res.status(404).json({ error: "Not found" });

    const updated = await prisma.project.update({
      where: { id: param(req, "id") },
      data: {
        ...(title       && { title:       title.slice(0, 80) }),
        ...(description && { description: description.slice(0, 1000) }),
      },
    });
    res.json({ project: updated });
  } catch (err) { next(err); }
});

/** DELETE /projects/:id — archive a project */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    await ProjectService.delete(req.userId!, param(req, "id"));
    res.json({ success: true });
  } catch (err) { next(err); }
});

/** PUT /projects/:id/slug — set a custom vanity slug */
router.put("/:id/slug", requireAuth, async (req, res, next) => {
  try {
    const id   = param(req, "id");
    const slug = (req.body.slug ?? "").toString().toLowerCase().trim();

    // Validate: 3–50 chars, alphanumeric + hyphens, no leading/trailing hyphens
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) {
      return res.status(400).json({
        error: "Slug must be 3–50 characters: lowercase letters, numbers, and hyphens (no leading/trailing hyphens).",
      });
    }

    const project = await prisma.project.findFirst({ where: { id, userId: req.userId! } });
    if (!project) return res.status(404).json({ error: "Not found" });

    // Check uniqueness
    const taken = await (prisma.project.findFirst as any)({ where: { slug, NOT: { id } } });
    if (taken) return res.status(409).json({ error: "That slug is already taken. Try another." });

    await (prisma.project.update as any)({ where: { id }, data: { slug } });
    res.json({ ok: true, slug });
  } catch (err) { next(err); }
});

/** GET /projects/:id/scoring — get scoring config */
router.get("/:id/scoring", requireAuth, async (req, res, next) => {
  try {
    // Fetch full project row (avoids Prisma type errors from new columns with stale client)
    const project = await (prisma.project.findFirst as any)({
      where: { id: param(req, "id"), userId: req.userId! },
    });
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json({ scoringConfig: project.scoringConfig ?? defaultScoringConfig() });
  } catch (err) { next(err); }
});

/** PUT /projects/:id/scoring — save scoring config */
router.put("/:id/scoring", requireAuth, async (req, res, next) => {
  try {
    const { scoringConfig } = req.body;
    if (!scoringConfig) return res.status(400).json({ error: "scoringConfig required" });
    // Verify ownership before updating
    const owned = await (prisma.project.findFirst as any)({
      where: { id: param(req, "id"), userId: req.userId! },
      select: { id: true },
    });
    if (!owned) return res.status(404).json({ error: "Not found" });
    await (prisma.project.update as any)({
      where: { id: param(req, "id") },
      data: { scoringConfig },
    });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/** GET /projects/:id/pacing-config — load pacing / difficulty config */
router.get("/:id/pacing-config", requireAuth, async (req, res, next) => {
  try {
    const project = await (prisma.project.findFirst as any)({
      where: { id: param(req, "id"), userId: req.userId! },
      select: { pacingConfig: true, genre: true },
    });
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json({ pacingConfig: project.pacingConfig ?? null, genre: project.genre ?? null });
  } catch (err) { next(err); }
});

/** PUT /projects/:id/pacing-config — save pacing / difficulty config */
router.put("/:id/pacing-config", requireAuth, async (req, res, next) => {
  try {
    const { pacingConfig } = req.body;
    if (!pacingConfig) return res.status(400).json({ error: "pacingConfig required" });
    const owned = await (prisma.project.findFirst as any)({
      where: { id: param(req, "id"), userId: req.userId! },
      select: { id: true },
    });
    if (!owned) return res.status(404).json({ error: "Not found" });
    await (prisma.project.update as any)({ where: { id: param(req, "id") }, data: { pacingConfig } });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/** GET /projects/:id/leaderboard-stats — aggregated score stats for the Studio dashboard */
router.get("/:id/leaderboard-stats", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    // Ownership check
    const project = await prisma.project.findFirst({ where: { id, userId: req.userId! }, select: { id: true } });
    if (!project) return res.status(404).json({ error: "Not found" });

    const ACTIVATION_THRESHOLD = 50;

    const [entries, uniqueCount] = await Promise.all([
      prisma.scoreEntry.findMany({
        where: { projectId: id },
        orderBy: { score: "desc" },
        take: 10,
        select: { playerName: true, score: true, createdAt: true },
      }),
      // Count distinct playerNames as a proxy for unique players
      prisma.scoreEntry.groupBy({
        by: ["playerName"],
        where: { projectId: id },
      }).then(g => g.length),
    ]);

    const totalEntries = await prisma.scoreEntry.count({ where: { projectId: id } });
    const topScore     = entries[0]?.score ?? 0;
    const isActive     = uniqueCount >= ACTIVATION_THRESHOLD;

    res.json({
      uniquePlayers: uniqueCount,
      totalEntries,
      topScore,
      activationThreshold: ACTIVATION_THRESHOLD,
      isActive,
      board: entries.map((e, i) => ({ rank: i + 1, playerName: e.playerName, score: e.score, createdAt: e.createdAt })),
    });
  } catch (err) { next(err); }
});

function defaultScoringConfig() {
  return {
    collectiblePoints: { coin: 10, gem: 25, star: 50 },
    timeBonusEnabled: false, timeBonusMax: 500,
    comboEnabled: false, comboThreshold: 5, comboMultiplier: 2,
    starThresholds: { "3": 800, "2": 400, "1": 0 },
    showHighScore: true,
  };
}

// ── RETIREMENT (Spec 41) ─────────────────────────────────────────────────────

/** POST /projects/:id/retire — initiate retirement */
router.post("/:id/retire", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    const { retireDate, playerNotice } = req.body as { retireDate?: string; playerNotice?: string };
    if (!retireDate) { res.status(400).json({ error: "retireDate is required" }); return; }

    const retireDateParsed = new Date(retireDate);
    const recentPlayers = await prisma.scoreEntry.count({
      where: { projectId: id, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
    });
    const minDays = recentPlayers > 100 ? 30 : 7;
    const noticeDays = (retireDateParsed.getTime() - Date.now()) / 86_400_000;
    if (noticeDays < minDays) {
      res.status(400).json({ error: `Requires ${minDays} days notice (game has ${recentPlayers} recent players)` });
      return;
    }

    const retirement = await (prisma.projectRetirement as any).create({
      data: { projectId: id, initiatedBy: req.userId!, retireDate: retireDateParsed, playerNotice: playerNotice ?? "This game is being retired.", status: "initiated" },
    });
    await (prisma.project.update as any)({ where: { id }, data: { status: "RETIRING" } });
    res.json({ retirement, message: `Game will be retired on ${retireDate}` });
  } catch (err) { next(err); }
});

/** POST /projects/:id/retire/cancel — cancel retirement */
router.post("/:id/retire/cancel", requireAuth, async (req, res, next) => {
  try {
    const id = param(req, "id");
    await (prisma.projectRetirement as any).deleteMany({ where: { projectId: id } });
    await (prisma.project.update as any)({ where: { id }, data: { status: "PUBLISHED" } });
    res.json({ message: "Retirement cancelled" });
  } catch (err) { next(err); }
});

export { router as projectsRouter };
