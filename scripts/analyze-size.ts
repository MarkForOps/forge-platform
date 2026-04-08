/**
 * Spec 35 — App Size Budget Analyzer
 * Usage: npx ts-node scripts/analyze-size.ts <project-id>
 * Outputs a size report and exits with code 1 if over budget.
 */
import fs from "fs/promises";
import path from "path";

interface SizeReport {
  total: number;          // MB
  breakdown: Record<string, number>; // category → MB
  overBudget: string[];
  warnings: string[];
  recommendations: string[];
}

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
    audio: { format: "ogg",   bitrate: 128 },
  },
};

async function walkDir(dir: string, files: { path: string; size: number }[] = []) {
  let entries: string[];
  try { entries = await fs.readdir(dir); } catch { return files; }
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const stat = await fs.stat(full).catch(() => null);
    if (!stat) continue;
    if (stat.isDirectory()) await walkDir(full, files);
    else files.push({ path: full, size: stat.size });
  }
  return files;
}

function toMB(bytes: number): number { return bytes / (1024 * 1024); }

function classify(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext)) return "images";
  if ([".ogg", ".mp3", ".wav", ".m4a", ".aac"].includes(ext))           return "audio";
  if ([".js",  ".ts",  ".mjs"].includes(ext))                           return "js";
  return "other";
}

export async function analyzeSize(projectId: string): Promise<SizeReport> {
  const budgetPath = `projects/${projectId}/game/size-budget.json`;
  let budget = DEFAULT_BUDGET;
  try {
    const raw = await fs.readFile(budgetPath, "utf-8");
    budget = JSON.parse(raw);
  } catch { /* use defaults */ }

  const assetDir  = `projects/${projectId}/game/public`;
  const distDir   = `projects/${projectId}/game/dist`;
  const allFiles  = await walkDir(assetDir);
  await walkDir(distDir, allFiles);

  const breakdown: Record<string, number> = { images: 0, audio: 0, js: 0, other: 0 };
  let total = 0;
  for (const f of allFiles) {
    breakdown[classify(f.path)] += f.size;
    total += f.size;
  }

  const overBudget: string[] = [];
  const warnings: string[] = [];
  const recommendations: string[] = [];

  const imgMB   = toMB(breakdown.images);
  const audioMB = toMB(breakdown.audio);
  const totalMB = toMB(total);

  if (imgMB > budget.budgets.assets.images.error)
    overBudget.push(`Images: ${imgMB.toFixed(1)}MB (limit: ${budget.budgets.assets.images.error}MB)`);
  else if (imgMB > budget.budgets.assets.images.warning)
    warnings.push(`Images approaching limit: ${imgMB.toFixed(1)}MB`);

  if (audioMB > budget.budgets.assets.audio.error)
    overBudget.push(`Audio: ${audioMB.toFixed(1)}MB (limit: ${budget.budgets.assets.audio.error}MB)`);
  else if (audioMB > budget.budgets.assets.audio.warning)
    warnings.push(`Audio approaching limit: ${audioMB.toFixed(1)}MB`);

  if (totalMB > budget.budgets.web.error)
    overBudget.push(`Total web assets: ${totalMB.toFixed(1)}MB (limit: ${budget.budgets.web.error}MB)`);
  else if (totalMB > budget.budgets.web.warning)
    warnings.push(`Total approaching limit: ${totalMB.toFixed(1)}MB`);

  if (overBudget.some(s => s.startsWith("Images")))
    recommendations.push("Compress PNGs to max 1024px width, 85% quality (run SizeOptimizer)");
  if (overBudget.some(s => s.startsWith("Audio")))
    recommendations.push("Convert audio to OGG at 128kbps — smaller than MP3");
  if (allFiles.some(f => f.size > 2 * 1024 * 1024))
    recommendations.push("Files >2MB found — consider lazy-loading them");

  return {
    total:     parseFloat(totalMB.toFixed(2)),
    breakdown: Object.fromEntries(Object.entries(breakdown).map(([k,v])=>[k, parseFloat(toMB(v).toFixed(2))])),
    overBudget,
    warnings,
    recommendations,
  };
}

// ── CLI entry ────────────────────────────────────────────────────────────────
const [,,projectId] = process.argv;
if (!projectId) { console.error("Usage: ts-node scripts/analyze-size.ts <project-id>"); process.exit(1); }

analyzeSize(projectId).then(report => {
  console.log("\n📦 Size Report for project:", projectId);
  console.log(`Total: ${report.total}MB`);
  console.log("Breakdown:", report.breakdown);
  if (report.warnings.length)    console.warn("\n⚠️  Warnings:\n" + report.warnings.map(w=>"  "+w).join("\n"));
  if (report.overBudget.length)  console.error("\n🔴 Over Budget:\n" + report.overBudget.map(w=>"  "+w).join("\n"));
  if (report.recommendations.length) console.log("\n💡 Recommendations:\n" + report.recommendations.map(r=>"  • "+r).join("\n"));
  process.exit(report.overBudget.length ? 1 : 0);
});
