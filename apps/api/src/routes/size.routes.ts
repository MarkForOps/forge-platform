/**
 * Spec 35 — Size Budget API
 * GET /size/:projectId/analysis  → runs analyzer, returns SizeReport
 * GET /size/:projectId/budget    → returns the size-budget.json for the project
 */
import { Router }       from "express";
import { requireAuth }  from "../middleware/auth.middleware";
import fs               from "fs/promises";
import path             from "path";

const router = Router();

const DEFAULT_BUDGET = {
  budgets: {
    apk:  { warning: 75,  error: 100, unit: "MB" },
    web:  { warning: 20,  error: 50,  unit: "MB" },
    assets: {
      images: { warning: 40, error: 60, unit: "MB" },
      audio:  { warning: 15, error: 25, unit: "MB" },
    },
  },
  compressionTargets: {
    png:   { maxWidthPx: 1024, quality: 85 },
    audio: { format: "ogg", bitrate: 128 },
  },
};

async function walkDir(dir: string, files: { path: string; size: number }[] = []) {
  let entries: string[];
  try { entries = await fs.readdir(dir); } catch { return files; }
  for (const e of entries) {
    const full = path.join(dir, e);
    const stat = await fs.stat(full).catch(() => null);
    if (!stat) continue;
    if (stat.isDirectory()) await walkDir(full, files);
    else files.push({ path: full, size: stat.size });
  }
  return files;
}

function classify(p: string): string {
  const ext = path.extname(p).toLowerCase();
  if ([".png",".jpg",".jpeg",".webp",".gif",".svg"].includes(ext)) return "images";
  if ([".ogg",".mp3",".wav",".m4a",".aac"].includes(ext))         return "audio";
  if ([".js",".mjs",".ts"].includes(ext))                         return "js";
  return "other";
}

router.get("/:projectId/analysis", requireAuth, async (req, res) => {
  const { projectId } = req.params;
  const budgetPath = `projects/${projectId}/game/size-budget.json`;
  let budget = DEFAULT_BUDGET;
  try { budget = JSON.parse(await fs.readFile(budgetPath, "utf-8")); } catch {}

  const all = await walkDir(`projects/${projectId}/game/public`);
  await walkDir(`projects/${projectId}/game/dist`, all);

  const breakdown: Record<string, number> = { images: 0, audio: 0, js: 0, other: 0 };
  let total = 0;
  for (const f of all) { breakdown[classify(f.path)] += f.size; total += f.size; }

  const toMB = (b: number) => parseFloat((b / 1024 / 1024).toFixed(2));
  const overBudget: string[] = [], warnings: string[] = [], recommendations: string[] = [];

  const imgMB = toMB(breakdown.images), audioMB = toMB(breakdown.audio), totalMB = toMB(total);

  if (imgMB > budget.budgets.assets.images.error)
    overBudget.push(`Images: ${imgMB}MB (limit: ${budget.budgets.assets.images.error}MB)`);
  else if (imgMB > budget.budgets.assets.images.warning)
    warnings.push(`Images approaching limit: ${imgMB}MB`);

  if (audioMB > budget.budgets.assets.audio.error)
    overBudget.push(`Audio: ${audioMB}MB (limit: ${budget.budgets.assets.audio.error}MB)`);
  else if (audioMB > budget.budgets.assets.audio.warning)
    warnings.push(`Audio approaching limit: ${audioMB}MB`);

  if (totalMB > budget.budgets.web.error)
    overBudget.push(`Total: ${totalMB}MB (limit: ${budget.budgets.web.error}MB)`);
  else if (totalMB > budget.budgets.web.warning)
    warnings.push(`Total approaching web limit: ${totalMB}MB`);

  if (overBudget.some(s => s.startsWith("Images")))
    recommendations.push("Run SizeOptimizer — resize PNGs to max 1024px, 85% quality");
  if (overBudget.some(s => s.startsWith("Audio")))
    recommendations.push("Convert audio to OGG 128kbps via SizeOptimizer");

  res.json({ total: totalMB, breakdown: Object.fromEntries(Object.entries(breakdown).map(([k,v])=>[k,toMB(v)])), overBudget, warnings, recommendations });
});

router.get("/:projectId/budget", requireAuth, async (req, res) => {
  const budgetPath = `projects/${req.params.projectId}/game/size-budget.json`;
  try { res.json(JSON.parse(await fs.readFile(budgetPath, "utf-8"))); }
  catch { res.json(DEFAULT_BUDGET); }
});

export { router as sizeRouter };
