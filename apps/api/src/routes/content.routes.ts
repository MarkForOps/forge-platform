/**
 * Spec 22 — Live Content System
 * Lets designers publish level/config updates that players receive at next launch,
 * without requiring a new game build or store submission.
 */
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";
import { moderateStrings, issueStrike } from "../middleware/moderation.middleware";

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
    const projectId = req.params.projectId as string;
    const draft = await (prisma.contentDraft.findUnique as any)({ where: { projectId } });
    if (!draft) return res.status(400).json({ error: "No draft to publish. Save a draft first." });

    // Spec 42 — Moderate strings before going live
    if (draft.strings && typeof draft.strings === "object") {
      const modResult = await moderateStrings(draft.strings as Record<string, string>, projectId);
      if (!modResult.approved) {
        await issueStrike(req.userId!, projectId, modResult.flagged.join("; "), "strike");
        return res.status(400).json({
          error: "Content blocked by moderation",
          reasons: modResult.flagged,
          message: "Please review your game text and try again.",
        });
      }
    }

    const current = await (prisma.liveContent.findFirst as any)({
      where: { projectId, isActive: true },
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

// ── RETIREMENT STATUS (Spec 41) ───────────────────────────────────────────────
/** GET /content/:projectId/retirement-status — game scaffold polls this for banner */
router.get("/:projectId/retirement-status", async (req, res) => {
  try {
    const ret = await (prisma.projectRetirement as any).findUnique({
      where: { projectId: req.params.projectId as string },
    });
    if (!ret) { res.json({ retiring: false }); return; }
    res.json({ retiring: true, retireDate: ret.retireDate, notice: ret.playerNotice });
  } catch { res.json({ retiring: false }); }
});

// ── VERSION DIFF (Spec 32) ────────────────────────────────────────────────────

interface LevelChange {
  levelId: number; type: "added" | "removed" | "modified";
  summary: string; tileChanges?: number;
  entityChanges?: { added: number; removed: number };
}
interface ContentDiff {
  levelChanges: LevelChange[]; configChanges: string[];
  stringChanges: string[]; totalChanges: number; summary: string;
}

function countTileChanges(a: number[][], b: number[][]): number {
  let n = 0; const rows = Math.max(a?.length ?? 0, b?.length ?? 0);
  for (let r = 0; r < rows; r++) {
    const ra = a?.[r] ?? [], rb = b?.[r] ?? [];
    const cols = Math.max(ra.length, rb.length);
    for (let c = 0; c < cols; c++) if ((ra[c] ?? 0) !== (rb[c] ?? 0)) n++;
  }
  return n;
}
function countEntityChanges(a: {col:number;row:number}[], b: {col:number;row:number}[]) {
  return {
    added:   b.filter(bv => !a.some(av => av.col===bv.col && av.row===bv.row)).length,
    removed: a.filter(av => !b.some(bv => av.col===bv.col && av.row===bv.row)).length,
  };
}
function diffObjects(a: Record<string,unknown>, b: Record<string,unknown>): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}
function computeDiff(a: Record<string,unknown>, b: Record<string,unknown>): ContentDiff {
  const la: {id:number;tiles:number[][];entities:{col:number;row:number}[]}[] = Array.isArray(a.levels) ? a.levels as never : [];
  const lb: typeof la = Array.isArray(b.levels) ? b.levels as never : [];
  const levelChanges: LevelChange[] = [];
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    const lvA = la[i], lvB = lb[i];
    if (!lvA && lvB) { levelChanges.push({ levelId: lvB.id, type: "added", summary: "New level added" }); continue; }
    if (lvA && !lvB) { levelChanges.push({ levelId: lvA.id, type: "removed", summary: "Level removed" }); continue; }
    if (lvA && lvB) {
      const tiles = countTileChanges(lvA.tiles, lvB.tiles);
      const ents  = countEntityChanges(lvA.entities ?? [], lvB.entities ?? []);
      if (tiles > 0 || ents.added > 0 || ents.removed > 0) {
        const parts = [];
        if (tiles > 0)       parts.push(`${tiles} tile${tiles !== 1 ? "s" : ""} changed`);
        if (ents.added > 0)  parts.push(`${ents.added} added`);
        if (ents.removed > 0)parts.push(`${ents.removed} removed`);
        levelChanges.push({ levelId: lvA.id, type: "modified", summary: parts.join(", "), tileChanges: tiles, entityChanges: ents });
      }
    }
  }
  const configChanges  = diffObjects((a.config  as Record<string,unknown>) ?? {}, (b.config  as Record<string,unknown>) ?? {});
  const stringChanges  = diffObjects((a.strings as Record<string,unknown>) ?? {}, (b.strings as Record<string,unknown>) ?? {});
  const mod = levelChanges.filter(l=>l.type==="modified").length;
  const add = levelChanges.filter(l=>l.type==="added").length;
  const rem = levelChanges.filter(l=>l.type==="removed").length;
  const parts = [];
  if (mod > 0) parts.push(`${mod} level${mod!==1?"s":""} modified`);
  if (add > 0) parts.push(`${add} level${add!==1?"s":""} added`);
  if (rem > 0) parts.push(`${rem} level${rem!==1?"s":""} removed`);
  if (configChanges.length > 0) parts.push(`${configChanges.length} settings changed`);
  return {
    levelChanges, configChanges, stringChanges,
    totalChanges: levelChanges.length + configChanges.length + stringChanges.length,
    summary: parts.length > 0 ? parts.join(" · ") : "No changes detected",
  };
}

/** GET /content/:projectId/diff?from=N&to=M */
router.get("/:projectId/diff", requireAuth, async (req, res, next) => {
  try {
    const projectId = req.params.projectId as string;
    const { from, to } = req.query as { from?: string; to?: string };
    if (!from || !to) { res.status(400).json({ error: "from and to version numbers required" }); return; }
    const [vA, vB] = await Promise.all([
      (prisma.liveContent.findFirst as (o:object)=>Promise<Record<string,unknown>|null>)({ where: { projectId, version: parseInt(from) } }),
      (prisma.liveContent.findFirst as (o:object)=>Promise<Record<string,unknown>|null>)({ where: { projectId, version: parseInt(to)   } }),
    ]);
    if (!vA || !vB) { res.status(404).json({ error: "Version not found" }); return; }
    res.json({ diff: computeDiff(vA, vB), from: parseInt(from), to: parseInt(to) });
  } catch (err) { next(err); }
});

// ── EDIT LOCKS (Spec 45) ──────────────────────────────────────────────────────

/** POST /content/:projectId/lock/:resource — acquire a 5-min edit lock */
router.post("/:projectId/lock/:resource", requireAuth, async (req, res) => {
  const projectId = req.params.projectId as string;
  const resource  = req.params.resource  as string;
  const userId    = req.userId!;
  const expiresAt = new Date(Date.now() + 5 * 60_000);
  try {
    const existing = await (prisma.editLock.findUnique as (o:object)=>Promise<{lockedBy:string;expiresAt:Date}|null>)({
      where: { projectId_resource: { projectId, resource } },
    });
    if (existing && existing.lockedBy !== userId && existing.expiresAt > new Date()) {
      const holder = await prisma.user.findUnique({ where: { id: existing.lockedBy }, select: { email: true } });
      res.status(409).json({ locked: true, lockedBy: holder?.email ?? "another user", expiresAt: existing.expiresAt });
      return;
    }
    await (prisma.editLock.upsert as (o:object)=>Promise<unknown>)({
      where: { projectId_resource: { projectId, resource } },
      create: { projectId, resource, lockedBy: userId, expiresAt },
      update: { lockedBy: userId, expiresAt },
    });
    res.json({ acquired: true, expiresAt });
  } catch { res.status(500).json({ error: "Lock acquisition failed" }); }
});

/** DELETE /content/:projectId/lock/:resource — release lock */
router.delete("/:projectId/lock/:resource", requireAuth, async (req, res) => {
  await (prisma.editLock.deleteMany as (o:object)=>Promise<unknown>)({
    where: { projectId: req.params.projectId as string, resource: req.params.resource as string, lockedBy: req.userId! },
  });
  res.json({ released: true });
});

export { router as contentRouter };
