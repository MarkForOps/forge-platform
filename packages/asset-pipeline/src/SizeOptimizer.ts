/**
 * Spec 35 — Auto-Compression Pipeline
 * Non-destructive: originals are preserved in assets/originals/ before compression.
 * Requires: sharp  (pnpm add sharp --filter @forge/asset-pipeline)
 *           ffmpeg (system: brew install ffmpeg / apt install ffmpeg)
 */
import { execSync } from "child_process";
import fs            from "fs/promises";
import path          from "path";

interface OptResult { optimized: number; savedBytes: number; }

async function findFiles(dir: string, exts: string[]): Promise<string[]> {
  const result: string[] = [];
  let entries: string[];
  try { entries = await fs.readdir(dir, { recursive: true } as any) as string[]; }
  catch { return result; }
  for (const e of entries) {
    if (exts.includes(path.extname(e).toLowerCase())) result.push(path.join(dir, e));
  }
  return result;
}

async function backupOriginal(filePath: string): Promise<void> {
  const dir  = path.dirname(filePath);
  const base = path.basename(filePath);
  const origDir = path.join(dir, "originals");
  await fs.mkdir(origDir, { recursive: true });
  const dest = path.join(origDir, base);
  try { await fs.access(dest); } catch { await fs.copyFile(filePath, dest); }
}

export class SizeOptimizer {

  static async optimizeImages(
    assetDir: string,
    maxWidth  = 1024,
    quality   = 85
  ): Promise<OptResult> {
    let optimized = 0, savedBytes = 0;

    let sharp: any;
    try { sharp = (await import("sharp")).default; }
    catch { console.warn("[SizeOptimizer] sharp not installed — skipping image compression"); return { optimized, savedBytes }; }

    const files = await findFiles(assetDir, [".png", ".jpg", ".jpeg"]);
    for (const file of files) {
      const before = (await fs.stat(file)).size;
      await backupOriginal(file);

      const img = sharp(file);
      const meta = await img.metadata();
      const resize = (meta.width ?? 0) > maxWidth ? img.resize({ width: maxWidth, withoutEnlargement: true }) : img;

      const isJpeg = file.endsWith(".jpg") || file.endsWith(".jpeg");
      const buf    = isJpeg
        ? await resize.jpeg({ quality }).toBuffer()
        : await resize.png ({ quality }).toBuffer();

      const after = buf.length;
      if (after < before) {
        await fs.writeFile(file, buf);
        savedBytes += before - after;
        optimized++;
      }
    }
    return { optimized, savedBytes };
  }

  static async optimizeAudio(
    assetDir : string,
    bitrate  = 128
  ): Promise<OptResult> {
    let optimized = 0, savedBytes = 0;

    // Check ffmpeg is available
    try { execSync("ffmpeg -version", { stdio: "ignore" }); }
    catch { console.warn("[SizeOptimizer] ffmpeg not found — skipping audio compression"); return { optimized, savedBytes }; }

    const files = await findFiles(assetDir, [".mp3", ".wav", ".m4a", ".aac"]);
    for (const file of files) {
      const before  = (await fs.stat(file)).size;
      await backupOriginal(file);
      const outFile = file.replace(/\.(mp3|wav|m4a|aac)$/i, ".ogg");
      try {
        execSync(`ffmpeg -y -i "${file}" -c:a libvorbis -b:a ${bitrate}k "${outFile}"`, { stdio: "ignore" });
        const after = (await fs.stat(outFile)).size;
        if (after < before) {
          await fs.unlink(file);   // remove original non-ogg
          savedBytes += before - after;
          optimized++;
        } else {
          await fs.unlink(outFile); // ogg was bigger — keep original
        }
      } catch { /* skip this file */ }
    }
    return { optimized, savedBytes };
  }

  static async optimizeAll(
    assetDir : string,
    opts     = { maxWidthPx: 1024, quality: 85, audioBitrate: 128 }
  ): Promise<{ images: OptResult; audio: OptResult }> {
    const [images, audio] = await Promise.all([
      this.optimizeImages(assetDir, opts.maxWidthPx, opts.quality),
      this.optimizeAudio(assetDir, opts.audioBitrate),
    ]);
    const totalSaved = images.savedBytes + audio.savedBytes;
    console.log(`[SizeOptimizer] Optimized ${images.optimized} images + ${audio.optimized} audio files`);
    console.log(`[SizeOptimizer] Saved ${(totalSaved / 1024 / 1024).toFixed(2)}MB total`);
    return { images, audio };
  }
}
