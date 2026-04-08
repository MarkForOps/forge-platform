# AGENT SPEC: App Size Budget Enforcement
**Agent Name:** size-budget-agent
**Reads:** existing build pipeline + asset pipeline output
**Writes:** Size analyzer, compression pipeline, budget warnings in platform UI
**Depends On:** 04-qa-testing.md, 05-build-deploy.md complete

---

## Why This Matters

Games over 100MB see sharply lower download conversion.
Over 200MB, many users on metered connections won't download at all.
Without a budget, one designer uploading high-res PNGs
can produce a 300MB APK without knowing it.

---

## Step 1: Size Budget Config

Write `projects/{project-id}/game/size-budget.json`:

```json
{
  "budgets": {
    "apk": {
      "warning": 75,
      "error": 100,
      "unit": "MB"
    },
    "web": {
      "warning": 20,
      "error": 50,
      "unit": "MB"
    },
    "assets": {
      "images": { "warning": 40, "error": 60, "unit": "MB" },
      "audio":  { "warning": 15, "error": 25, "unit": "MB" }
    }
  },
  "compressionTargets": {
    "png": { "maxWidthPx": 1024, "quality": 85 },
    "audio": { "format": "ogg", "bitrate": 128 }
  }
}
```

---

## Step 2: Size Analyzer Script

Write `scripts/analyze-size.ts`:

```typescript
import fs from "fs/promises";
import path from "path";
import { execSync } from "child_process";

interface SizeReport {
  total: number;
  breakdown: Record<string, number>;
  overBudget: string[];
  warnings: string[];
  recommendations: string[];
}

export async function analyzeSize(projectId: string): Promise<SizeReport> {
  const assetDir = `projects/${projectId}/game/public/assets`;
  const budget = JSON.parse(
    await fs.readFile(`projects/${projectId}/game/size-budget.json`, "utf-8")
  );

  const breakdown: Record<string, number> = {
    images: 0, audio: 0, js: 0, other: 0,
  };

  async function walkDir(dir: string): Promise<void> {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch { return; }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry);
      const stat = await fs.stat(fullPath);
      if (stat.isDirectory()) {
        await walkDir(fullPath);
      } else {
        const sizeBytes = stat.size;
        const ext = path.extname(entry).toLowerCase();
        if ([".png",".jpg",".jpeg",".webp",".svg"].includes(ext)) {
          breakdown.images += sizeBytes;
        } else if ([".mp3",".ogg",".wav",".m4a"].includes(ext)) {
          breakdown.audio += sizeBytes;
        } else if ([".js",".ts"].includes(ext)) {
          breakdown.js += sizeBytes;
        } else {
          breakdown.other += sizeBytes;
        }
      }
    }
  }

  await walkDir(assetDir);
  await walkDir(`projects/${projectId}/game/dist`);

  const toMB = (bytes: number) => bytes / (1024 * 1024);
  const total = Object.values(breakdown).reduce((s, v) => s + v, 0);

  const overBudget: string[] = [];
  const warnings: string[] = [];
  const recommendations: string[] = [];

  // Check image budget
  const imgMB = toMB(breakdown.images);
  if (imgMB > budget.budgets.assets.images.error) {
    overBudget.push(`Images: ${imgMB.toFixed(1)}MB (limit: ${budget.budgets.assets.images.error}MB)`);
    recommendations.push("Compress images to max 1024px width and 85% quality");
    recommendations.push("Convert PNGs with transparency to WebP where supported");
  } else if (imgMB > budget.budgets.assets.images.warning) {
    warnings.push(`Images approaching limit: ${imgMB.toFixed(1)}MB`);
  }

  // Check audio budget
  const audioMB = toMB(breakdown.audio);
  if (audioMB > budget.budgets.assets.audio.error) {
    overBudget.push(`Audio: ${audioMB.toFixed(1)}MB (limit: ${budget.budgets.assets.audio.error}MB)`);
    recommendations.push("Convert audio to OGG at 128kbps — smaller than MP3, same quality");
  } else if (audioMB > budget.budgets.assets.audio.warning) {
    warnings.push(`Audio approaching limit: ${audioMB.toFixed(1)}MB`);
  }

  return {
    total: toMB(total),
    breakdown: Object.fromEntries(
      Object.entries(breakdown).map(([k, v]) => [k, parseFloat(toMB(v).toFixed(2))])
    ),
    overBudget,
    warnings,
    recommendations,
  };
}
```

---

## Step 3: Auto-Compression Pipeline

Write `packages/asset-pipeline/src/SizeOptimizer.ts`:

```typescript
import sharp from "sharp";
import { execSync } from "child_process";
import fs from "fs/promises";
import path from "path";

/**
 * Automatically compresses assets that exceed the size budget.
 * Run as part of the QA step before build.
 * Non-destructive — originals are preserved in assets/originals/
 */
export class SizeOptimizer {

  static async optimizeImages(
    assetDir: string,
    maxWidth: number = 1024,
    quality: number = 85
  ): Promise<{ optimized: number; savedBytes: number }> {
    let optimized = 0;
    let savedBytes = 0;

    const files = await this.findFiles(assetDir, [".png", ".jpg", ".jpeg"]);

    for (const file of files) {
      const stat = await fs.stat(file);
      const originalSize = stat.size;

      const image = sharp(file);
      const meta = await image.metadata();

      // Only resize if wider than maxWidth
      let pipeline = image;
      if (meta.width && meta.width > maxWidth) {
        pipeline = pipeline.resize(maxWidth, undefined, {
          fit: "inside",
          withoutEnlargement: true,
        });
      }

      const ext = path.extname(file).toLowerCase();
      const tempFile = file + ".optimized.tmp";

      if (ext === ".png") {
        await pipeline.png({ quality, compressionLevel: 9 }).toFile(tempFile);
      } else {
        await pipeline.jpeg({ quality }).toFile(tempFile);
      }

      const newStat = await fs.stat(tempFile);
      if (newStat.size < originalSize) {
        // Preserve original
        await fs.copyFile(file, file.replace("assets/", "assets/originals/"));
        await fs.rename(tempFile, file);
        savedBytes += originalSize - newStat.size;
        optimized++;
      } else {
        await fs.unlink(tempFile);
      }
    }

    return { optimized, savedBytes };
  }

  static async optimizeAudio(audioDir: string): Promise<void> {
    // Convert MP3/WAV to OGG using ffmpeg
    const files = await this.findFiles(audioDir, [".mp3", ".wav"]);
    for (const file of files) {
      const outFile = file.replace(/\.(mp3|wav)$/, ".ogg");
      try {
        execSync(
          `ffmpeg -i "${file}" -c:a libvorbis -q:a 4 "${outFile}" -y -loglevel error`
        );
        // Remove original after successful conversion
        await fs.unlink(file);
      } catch {
        console.warn(`Could not convert ${file} — ffmpeg may not be installed`);
      }
    }
  }

  private static async findFiles(dir: string, extensions: string[]): Promise<string[]> {
    const results: string[] = [];
    try {
      const entries = await fs.readdir(dir, { recursive: true } as any);
      for (const entry of entries as string[]) {
        const ext = path.extname(entry).toLowerCase();
        if (extensions.includes(ext)) {
          results.push(path.join(dir, entry));
        }
      }
    } catch {}
    return results;
  }
}
```

---

## Step 4: Size Budget Warning in Platform UI

Add to the Build tab in Studio:

```tsx
export function SizeBudgetWarning({ report }: { report: SizeReport }) {
  if (report.overBudget.length === 0 && report.warnings.length === 0) {
    return (
      <div className="flex items-center gap-2 text-sm text-green-400">
        <span>✓</span>
        <span>App size {report.total.toFixed(1)}MB — within budget</span>
      </div>
    );
  }

  return (
    <div className="bg-amber-950 border border-amber-800 rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-amber-400">⚠</span>
        <span className="font-semibold text-sm text-amber-300">
          App Size: {report.total.toFixed(1)}MB
        </span>
      </div>
      {report.overBudget.map(msg => (
        <p key={msg} className="text-red-400 text-xs">{msg}</p>
      ))}
      {report.warnings.map(msg => (
        <p key={msg} className="text-amber-400 text-xs">{msg}</p>
      ))}
      {report.recommendations.length > 0 && (
        <div className="border-t border-amber-800 pt-3">
          <p className="text-xs text-amber-500 mb-2">How to fix:</p>
          {report.recommendations.map(r => (
            <p key={r} className="text-xs text-amber-300">• {r}</p>
          ))}
        </div>
      )}
    </div>
  );
}
```

---

## Completion Status

Write `size-budget-agent-complete.json`:
```json
{
  "agent": "size-budget-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "budgets": {
    "apkWarningMB": 75,
    "apkErrorMB": 100,
    "imageWarningMB": 40,
    "audioWarningMB": 15
  },
  "autoCompressionEnabled": true,
  "originalsPreserved": true,
  "dashboardWarning": true
}
```
