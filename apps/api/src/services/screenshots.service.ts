/**
 * Marketing screenshot compositor (Spec 24).
 *
 * Uses sharp + SVG (no native canvas bindings needed).
 * Produces App Store / Play Store sized PNGs from:
 *   - The project's background image (as the "gameplay" visual)
 *   - GDD title + tagline for text overlays
 *   - A palette-derived colour gradient background
 */
import sharp from "sharp";
import * as fs from "fs";
import * as path from "path";
import { getBuildsDir, bgPath } from "../lib/storage";

// ─── Device size definitions ──────────────────────────────────────────────────

export const IOS_SIZES = [
  { name: "iphone_6_9", label: "iPhone 6.9\"",  width: 1320, height: 2868 },
  { name: "iphone_6_5", label: "iPhone 6.5\"",  width: 1284, height: 2778 },
  { name: "iphone_5_5", label: "iPhone 5.5\"",  width: 1242, height: 2208 },
  { name: "ipad_13",    label: "iPad 13\"",      width: 2048, height: 2732 },
] as const;

export const ANDROID_SIZES = [
  { name: "android_phone",   label: "Android Phone",   width: 1080, height: 1920 },
  { name: "android_feature", label: "Android Feature Graphic", width: 1024, height: 500 },
] as const;

export const ALL_SIZES = [...IOS_SIZES, ...ANDROID_SIZES];

// ─── Narrative slots ──────────────────────────────────────────────────────────

export const SCREENSHOT_SLOTS = [
  { slot: 1, headline: "{{title}}", sub: "{{tagline}}", bgAlpha: 0.45 },
  { slot: 2, headline: "Adventure awaits", sub: "{{levelCount}} levels of non-stop action", bgAlpha: 0.35 },
  { slot: 3, headline: "Collect & conquer", sub: "Rare items hidden in every level", bgAlpha: 0.4 },
  { slot: 4, headline: "Beat the clock", sub: "Earn 3 stars on every level", bgAlpha: 0.3 },
  { slot: 5, headline: "Play anywhere", sub: "Free to download · No Wi-Fi needed", bgAlpha: 0.5 },
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function escapeXml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "").slice(0, 6);
  return {
    r: parseInt(h.slice(0, 2), 16) || 0,
    g: parseInt(h.slice(2, 4), 16) || 0,
    b: parseInt(h.slice(4, 6), 16) || 0,
  };
}

/**
 * Substitute {{key}} placeholders with raw values.
 * escapeXml() is called later in the compositor for all text going into SVG.
 */
function resolve(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? k);
}

// ─── Main compositor ──────────────────────────────────────────────────────────
// Strategy: use sharp.create() for the solid background (no SVG), then overlay
// a text-only SVG and optionally the gameplay image. Avoids librsvg rect quirks.

async function compositeScreenshot(opts: {
  width: number; height: number;
  bgColor: string; accentColor: string;
  headline: string; sub: string;
  gameplayImagePath: string | null;
  bgAlpha: number;
  outputPath: string;
}): Promise<void> {
  const { width, height, bgColor, accentColor, headline, sub, gameplayImagePath, outputPath } = opts;

  const cx     = Math.round(width / 2);
  const headSz = Math.round(width * 0.072);
  const subSz  = Math.round(width * 0.036);
  const headY  = Math.round(height * 0.13);
  const subY   = Math.round(headY + headSz * 1.8);
  const botY   = Math.round(height * 0.93);
  const bSz    = Math.round(width * 0.026);

  // 1. Solid background via sharp.create (no SVG, guaranteed to work)
  const bgRgb = hexToRgb(bgColor);
  const baseBuf = await sharp({
    create: { width, height, channels: 3, background: bgRgb },
  }).png().toBuffer();

  // 2. Text-only SVG overlay (no fills, no rects — just text on transparent bg)
  // SVG attributes kept minimal for maximum librsvg 2.x compatibility.
  // All dynamic text must go through escapeXml() before being embedded in SVG XML
  const safeHead = escapeXml(headline);
  const safeSub  = escapeXml(sub);

  const textSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<text x="${cx}" y="${headY}" font-size="${headSz}" font-weight="bold" fill="white" text-anchor="middle">${safeHead}</text>` +
    `<text x="${cx}" y="${subY}" font-size="${subSz}" fill="#cccccc" text-anchor="middle">${safeSub}</text>` +
    `<text x="${cx}" y="${botY}" font-size="${bSz}" fill="#888888" text-anchor="middle">Free to Download</text>` +
    `</svg>`,
    "utf-8",
  );
  const textBuf = await sharp(textSvg).png().toBuffer();

  // 3. Build composite layer list
  const layers: sharp.OverlayOptions[] = [{ input: textBuf, top: 0, left: 0 }];

  // Optional: game background image in the centre zone
  if (gameplayImagePath && fs.existsSync(gameplayImagePath)) {
    const gameW    = Math.round(width * 0.86);
    const gameH    = Math.round(height * 0.58);
    const gameLeft = Math.round((width - gameW) / 2);
    const gameTop  = Math.round(height * 0.25);

    const gameImg = await sharp(gameplayImagePath)
      .resize(gameW, gameH, { fit: "cover", position: "centre" })
      .png()
      .toBuffer();

    // Insert gameplay image between background and text (index 0 = bottom-most)
    layers.unshift({ input: gameImg, top: gameTop, left: gameLeft });
  }

  // 4. Composite: base colour → [game image] → text
  await sharp(baseBuf)
    .composite(layers)
    .png({ compressionLevel: 8 })
    .toFile(outputPath);
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface ScreenshotResult {
  slot: number;
  size: string;
  label: string;
  path: string;
  url: string;
}

export interface IconSize { size: number; path: string; url: string }
export interface GenerateResult {
  screenshots: ScreenshotResult[];
  icons: IconSize[];
  videoGuide: string;
}

export async function generateStoreAssets(
  projectId: string,
  gdd: Record<string, any>,
  API_BASE: string,
): Promise<GenerateResult> {
  const outDir = path.join(getBuildsDir(), "store", projectId);
  const ssDir  = path.join(outDir, "screenshots");
  const icnDir = path.join(outDir, "icons");
  fs.mkdirSync(ssDir,  { recursive: true });
  fs.mkdirSync(icnDir, { recursive: true });

  // Extract metadata from GDD (handle both flat and nested shapes)
  const title      = gdd.title ?? gdd.meta?.title ?? "My Game";
  const tagline    = gdd.tagline ?? gdd.storePresence?.shortDescription ?? gdd.shortDescription ?? "";
  const palette    = gdd.artStyle?.palette ?? gdd.palette ?? {};
  const bgColor    = palette.background ?? "#1a0a2e";
  const accentColor = palette.primary ?? "#7c3aed";
  const levelCount = gdd.levels?.totalCount ?? gdd.levelCount ?? "10";

  const vars: Record<string, string> = {
    title, tagline, levelCount: String(levelCount),
  };

  // Use the uploaded background image as the gameplay visual
  const gameplayImg = fs.existsSync(bgPath(projectId)) ? bgPath(projectId) : null;

  // ── Generate screenshots ──────────────────────────────────────────────────
  const screenshots: ScreenshotResult[] = [];

  for (const slot of SCREENSHOT_SLOTS) {
    const headline = resolve(slot.headline, vars);
    const sub      = resolve(slot.sub, vars);

    for (const sz of ALL_SIZES) {
      // Feature graphic (landscape) — only for slot 1
      if (sz.name === "android_feature" && slot.slot !== 1) continue;

      const fname   = `slot${slot.slot}_${sz.name}.png`;
      const outPath = path.join(ssDir, fname);
      await compositeScreenshot({
        width: sz.width, height: sz.height,
        bgColor, accentColor,
        headline, sub,
        gameplayImagePath: gameplayImg,
        bgAlpha: slot.bgAlpha,
        outputPath: outPath,
      });
      screenshots.push({
        slot: slot.slot, size: sz.name, label: sz.label,
        path: outPath,
        url: `${API_BASE}/projects/${projectId}/store/screenshots/${fname}`,
      });
    }
  }

  // ── Generate icon sizes from bg image (as placeholder) ───────────────────
  const ICON_SIZES = [1024, 512, 192, 180, 144, 120, 96, 76, 72, 60, 57, 48, 40, 36, 29, 20];
  const icons: IconSize[] = [];

  if (gameplayImg) {
    for (const sz of ICON_SIZES) {
      const fname   = `icon-${sz}.png`;
      const outPath = path.join(icnDir, fname);
      // Square crop from centre then resize
      await sharp(gameplayImg)
        .resize(sz, sz, { fit: "cover", position: "centre" })
        .png()
        .toFile(outPath);
      icons.push({
        size: sz, path: outPath,
        url: `${API_BASE}/projects/${projectId}/store/icons/${fname}`,
      });
    }
  }

  // ── Write video production guide ─────────────────────────────────────────
  const guide = `# App Preview Video — ${title}
Total duration: ~23 seconds

## Shot List

### Shot 1 (3s) — Title card
Show the game logo / title on the main background. Character idle animation.
Overlay: "${title}"

### Shot 2 (5s) — Core mechanic
Player performing primary action (running, jumping, collecting).
No text overlay — let gameplay speak.

### Shot 3 (4s) — Reward moment
Collecting items, score incrementing, particle effect burst.

### Shot 4 (4s) — Tension / near-miss
Close call with an obstacle. Player survives.

### Shot 5 (4s) — Level complete
Stars animation, score total screen.
Overlay: "⭐⭐⭐"

### Shot 6 (3s) — Call to action
Theme background, minimal text.
Overlay: "Free to Download"

## Recording Instructions
1. Run the game: \`cd game-builds/projects/${projectId}/game && npm run dev\`
2. Open \`localhost:5173\` in Chrome DevTools → Device mode → iPhone 14 Pro (390×844)
3. Record each shot and name them shot-1.mp4 … shot-6.mp4
4. Place in: \`game-builds/store/${projectId}/video/\`

## FFmpeg Assembly
\`\`\`bash
ffmpeg -f concat -safe 0 -i filelist.txt \\
  -c:v libx264 -preset slow -crf 18 -movflags +faststart \\
  -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2" \\
  app-preview.mp4
\`\`\`
Apple: H.264, 15–30s, 1080×1920 portrait
Google Play: MP4, 1080×1920, 30s minimum
`;
  const videoDir = path.join(outDir, "video");
  fs.mkdirSync(videoDir, { recursive: true });
  fs.writeFileSync(path.join(videoDir, "production-guide.md"), guide, "utf-8");

  return { screenshots, icons, videoGuide: guide };
}
