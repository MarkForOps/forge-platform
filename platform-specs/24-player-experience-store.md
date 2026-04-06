# AGENT SPEC: Player Experience — Store Presence & First Impression
**Agent Name:** player-experience-store-agent
**Reads:** `gdd.json` + `assets/` + `character-manifest.json`
**Writes:** Marketing screenshot compositor, app preview video script, icon validator, rating prompt system
**Depends On:** 02-asset-pipeline.md, 06-store-publishing.md complete
**Run After:** Game is working and QA passes — this is the final polish layer before submission

---

## Why This Matters

A player makes their download decision in under 8 seconds in the store.
Screenshots are the #1 factor — not the description, not the rating.
This spec replaces raw gameplay captures with proper marketing screenshots
and builds every other store-presence asset to professional standard.

---

## Step 1: Marketing Screenshot Compositor

The existing spec 06 generates screenshots programmatically but produces
gameplay captures. Replace that output with proper marketing screenshots.

Write `packages/asset-pipeline/src/MarketingScreenshots.ts`:

```typescript
import { createCanvas, loadImage, registerFont } from "canvas";
import sharp from "sharp";
import path from "path";
import fs from "fs/promises";

/**
 * Generates App Store / Play Store marketing screenshots.
 * Each screenshot = device frame + gameplay image + headline overlay.
 *
 * These are MARKETING assets, not gameplay captures.
 * They communicate the fantasy and feeling of the game,
 * not what the UI literally looks like.
 */
export class MarketingScreenshots {

  /**
   * Five-screenshot narrative arc — each image tells one part of the story.
   * The arc: Fantasy → Mechanic → Progression → Reward → Promise
   */
  static readonly SCREENSHOT_NARRATIVE = [
    {
      slot: 1,
      headline: "{{gameTitle}}",           // Game name large — establishes identity
      subheadline: "{{tagline}}",           // One-line hook from GDD
      focus: "world",                       // Show the world, character prominent
      backgroundColor: "palette.background",
    },
    {
      slot: 2,
      headline: "{{mechanicVerb}} your way through",  // Action verb from GDD coreLoop
      subheadline: "{{levelCount}} hand-crafted levels",
      focus: "gameplay",                    // Show the core mechanic in action
      backgroundColor: "palette.primary",
    },
    {
      slot: 3,
      headline: "Discover secrets",
      subheadline: "Rare collectibles hidden in every level",
      focus: "collectible",                 // Show gem/rare item with glow
      backgroundColor: "palette.secondary",
    },
    {
      slot: 4,
      headline: "Earn your stars",
      subheadline: "Beat the clock for a perfect 3-star run",
      focus: "stars",                       // Show star rating UI prominently
      backgroundColor: "palette.background",
    },
    {
      slot: 5,
      headline: "Play anywhere",
      subheadline: "Free to download. No Wi-Fi needed.",
      focus: "lifestyle",                   // Simpler image, benefit-focused
      backgroundColor: "palette.primary",
    },
  ];

  /**
   * iOS required sizes (portrait)
   */
  static readonly IOS_SIZES = [
    { name: "6.9inch",  width: 1320, height: 2868 },  // iPhone 16 Pro Max
    { name: "6.5inch",  width: 1284, height: 2778 },  // iPhone 14 Plus
    { name: "5.5inch",  width: 1242, height: 2208 },  // iPhone 8 Plus
    { name: "ipad_13",  width: 2048, height: 2732 },  // iPad Pro 12.9"
  ];

  /**
   * Android required sizes
   */
  static readonly ANDROID_SIZES = [
    { name: "phone",    width: 1080, height: 1920 },
    { name: "tablet7",  width: 1200, height: 1920 },
    { name: "feature",  width: 1024, height: 500  },  // Feature graphic (landscape)
  ];

  /**
   * Generate all marketing screenshots for a project.
   * Reads gameplay screenshots from the QA step and composes them
   * into proper marketing assets.
   */
  static async generateAll(
    projectId: string,
    gdd: any,
    gameplayImagePaths: string[]
  ): Promise<void> {
    const outputDir = `projects/${projectId}/store/screenshots`;
    await fs.mkdir(outputDir, { recursive: true });

    const palette = gdd.artStyle.palette;
    const strings = {
      gameTitle: gdd.meta.title,
      tagline: gdd.storePresence.shortDescription,
      mechanicVerb: capitalize(gdd.coreLoop.primaryVerb),
      levelCount: gdd.levels.totalCount,
    };

    // Generate for each narrative slot × each device size
    for (const slot of this.SCREENSHOT_NARRATIVE) {
      const gameplayPath = gameplayImagePaths[slot.slot - 1] ?? gameplayImagePaths[0];

      for (const size of [...this.IOS_SIZES, ...this.ANDROID_SIZES]) {
        const outputPath = path.join(outputDir, `${size.name}_slot${slot.slot}.png`);
        await this.composeScreenshot({
          size,
          slot,
          gameplayImagePath: gameplayPath,
          palette,
          strings,
          outputPath,
        });
      }
    }

    // Generate feature graphic (Android banner — landscape, different layout)
    await this.composeFeatureGraphic({
      projectId,
      gdd,
      palette,
      strings,
      outputPath: path.join(outputDir, "android_feature_graphic.png"),
    });
  }

  private static async composeScreenshot(opts: {
    size: { width: number; height: number; name: string };
    slot: typeof MarketingScreenshots.SCREENSHOT_NARRATIVE[0];
    gameplayImagePath: string;
    palette: any;
    strings: Record<string, any>;
    outputPath: string;
  }): Promise<void> {
    const { size, slot, gameplayImagePath, palette, strings, outputPath } = opts;
    const canvas = createCanvas(size.width, size.height);
    const ctx = canvas.getContext("2d");

    // Resolve background color from palette path
    const bgColor = slot.backgroundColor.startsWith("palette.")
      ? palette[slot.backgroundColor.replace("palette.", "")]
      : slot.backgroundColor;

    // === BACKGROUND ===
    // Gradient from palette color to slightly darker at bottom
    const grad = ctx.createLinearGradient(0, 0, 0, size.height);
    grad.addColorStop(0, bgColor);
    grad.addColorStop(1, darkenHex(bgColor, 0.2));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size.width, size.height);

    // Subtle texture dots (adds depth without gradients)
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let x = 0; x < size.width; x += 40) {
      for (let y = 0; y < size.height; y += 40) {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // === GAMEPLAY IMAGE ===
    // Takes up the middle 65% of the screen, centered
    const gameImg = await loadImage(gameplayImagePath);
    const gameH = size.height * 0.65;
    const gameW = (gameImg.width / gameImg.height) * gameH;
    const gameX = (size.width - gameW) / 2;
    const gameY = size.height * 0.22;

    // Drop shadow behind gameplay image
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = size.width * 0.05;
    ctx.shadowOffsetY = size.width * 0.02;
    ctx.drawImage(gameImg, gameX, gameY, gameW, gameH);
    ctx.restore();

    // Rounded corners on gameplay image (clip)
    const radius = size.width * 0.04;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(gameX, gameY, gameW, gameH, radius);
    ctx.clip();
    ctx.drawImage(gameImg, gameX, gameY, gameW, gameH);
    ctx.restore();

    // === HEADLINE TEXT ===
    // Headline sits in top 20% of screen
    const headlineFontSize = size.width * 0.075;
    const subheadlineFontSize = size.width * 0.038;
    const topCenter = size.height * 0.12;

    // Headline
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${headlineFontSize}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Resolve template strings
    const headlineText = resolveTemplate(slot.headline, strings);
    drawTextWithShadow(ctx, headlineText, size.width / 2, topCenter, "rgba(0,0,0,0.5)");

    // Subheadline
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = `${subheadlineFontSize}px Arial`;
    const subText = resolveTemplate(slot.subheadline, strings);
    drawTextWithShadow(ctx, subText, size.width / 2, topCenter + headlineFontSize * 1.2, "rgba(0,0,0,0.3)");

    // === BOTTOM BADGE ===
    // Small "Free to play" or rating badge at bottom
    const badgeY = size.height * 0.93;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.roundRect(size.width / 2 - 80, badgeY - 14, 160, 28, 14);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = `${size.width * 0.025}px Arial`;
    ctx.fillText("Free to Download", size.width / 2, badgeY);

    // Save
    const buffer = canvas.toBuffer("image/png");
    await sharp(buffer).png({ quality: 95 }).toFile(outputPath);
  }

  private static async composeFeatureGraphic(opts: {
    projectId: string;
    gdd: any;
    palette: any;
    strings: Record<string, any>;
    outputPath: string;
  }): Promise<void> {
    const { gdd, palette, strings, outputPath } = opts;
    const w = 1024, h = 500;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");

    // Wide landscape gradient
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, palette.background);
    grad.addColorStop(1, palette.primary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Game title — large, left-anchored
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold 80px Arial`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    drawTextWithShadow(ctx, gdd.meta.title, 60, h * 0.42, "rgba(0,0,0,0.4)");

    // Tagline
    ctx.font = `32px Arial`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(gdd.storePresence.shortDescription, 60, h * 0.62);

    const buffer = canvas.toBuffer("image/png");
    await sharp(buffer).png({ quality: 95 }).toFile(outputPath);
  }
}

// ── HELPERS ────────────────────────────────────────────────────────────

function resolveTemplate(template: string, vars: Record<string, any>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? key));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function darkenHex(hex: string, amount: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const d = (v: number) => Math.max(0, Math.floor(v * (1 - amount))).toString(16).padStart(2, "0");
  return `#${d(r)}${d(g)}${d(b)}`;
}

function drawTextWithShadow(
  ctx: any, text: string, x: number, y: number, shadowColor: string
): void {
  ctx.save();
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillText(text, x, y);
  ctx.restore();
}
```

---

## Step 2: App Icon Validator

App icons must read clearly at 57×57px (search results size).
The AI-generated icon often has too much detail at small sizes.

Write `packages/asset-pipeline/src/IconValidator.ts`:

```typescript
import sharp from "sharp";
import path from "path";
import fs from "fs/promises";

export interface IconValidationResult {
  passed: boolean;
  warnings: string[];
  sizes: { size: number; path: string }[];
}

/**
 * Validates the app icon reads at all required sizes.
 * Generates all required size variants from the master 1024x1024 icon.
 *
 * Common failure: icon looks great at 1024px but is an unreadable
 * blob at 57px. This validator generates and saves the small size
 * so a human can review it.
 */
export class IconValidator {

  static readonly IOS_SIZES = [1024, 180, 120, 87, 80, 76, 60, 58, 57, 40, 29, 20];
  static readonly ANDROID_SIZES = [512, 192, 144, 96, 72, 48, 36];

  static async validate(
    iconPath: string,
    outputDir: string
  ): Promise<IconValidationResult> {
    const warnings: string[] = [];
    const sizes: { size: number; path: string }[] = [];

    await fs.mkdir(path.join(outputDir, "icon-sizes"), { recursive: true });

    // Generate all sizes
    for (const size of [...new Set([...this.IOS_SIZES, ...this.ANDROID_SIZES])]) {
      const outPath = path.join(outputDir, "icon-sizes", `icon-${size}.png`);
      await sharp(iconPath)
        .resize(size, size, { fit: "cover" })
        .png()
        .toFile(outPath);
      sizes.push({ size, path: outPath });
    }

    // Analyze small size for legibility
    const smallIcon = await sharp(iconPath)
      .resize(57, 57)
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Check contrast — compare brightest and darkest regions
    const pixels = smallIcon.data;
    let min = 255, max = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      min = Math.min(min, brightness);
      max = Math.max(max, brightness);
    }
    const contrast = max - min;

    if (contrast < 60) {
      warnings.push(
        `Low contrast at 57px (${Math.round(contrast)}/255). ` +
        `Icon may be hard to see in search results. ` +
        `Check icon-sizes/icon-57.png to review.`
      );
    }

    // Check if icon is too complex (too many unique colors at small size)
    const uniqueColors = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4) {
      // Quantize to 32-level buckets to count distinct color regions
      const r = Math.floor(pixels[i] / 32) * 32;
      const g = Math.floor(pixels[i + 1] / 32) * 32;
      const b = Math.floor(pixels[i + 2] / 32) * 32;
      uniqueColors.add(`${r},${g},${b}`);
    }

    if (uniqueColors.size > 40) {
      warnings.push(
        `Icon has ${uniqueColors.size} distinct color regions at 57px — may look cluttered. ` +
        `Simpler icons (1-2 dominant shapes) read better at small sizes.`
      );
    }

    return {
      passed: warnings.length === 0,
      warnings,
      sizes,
    };
  }

  /**
   * Generate the iOS AppIcon.appiconset Contents.json
   * that Xcode needs for the icon to be included in the build.
   */
  static async generateXcodeAssetCatalog(
    iconDir: string,
    outputDir: string
  ): Promise<void> {
    const contentsJson = {
      images: this.IOS_SIZES.map(size => ({
        filename: `icon-${size}.png`,
        idiom: size >= 76 ? "ipad" : "iphone",
        scale: "1x",
        size: `${size}x${size}`,
      })),
      info: { author: "forge-platform", version: 1 }
    };

    const xcodeDir = path.join(outputDir, "AppIcon.appiconset");
    await fs.mkdir(xcodeDir, { recursive: true });
    await fs.writeFile(
      path.join(xcodeDir, "Contents.json"),
      JSON.stringify(contentsJson, null, 2)
    );

    // Copy icon files
    for (const size of this.IOS_SIZES) {
      await fs.copyFile(
        path.join(iconDir, `icon-${size}.png`),
        path.join(xcodeDir, `icon-${size}.png`)
      );
    }
  }
}
```

---

## Step 3: App Preview Video Script Generator

App Store and Play Store both surface preview videos prominently.
This generates a shot list and FFmpeg command — the actual video
is assembled from gameplay recordings the agent captures via headless browser.

Write `packages/asset-pipeline/src/AppPreviewVideo.ts`:

```typescript
import { execSync } from "child_process";
import fs from "fs/promises";
import path from "path";

export interface VideoShot {
  durationSeconds: number;
  description: string;       // What to show
  captureAction?: string;    // Input to simulate (e.g. "jump", "collect")
  overlayText?: string;      // Text overlay for this shot
}

/**
 * Generates the shot list for a 15-30 second app preview video.
 * Designed around the "show don't tell" principle — no voiceover,
 * just gameplay with music and minimal text overlays.
 *
 * Structure:
 * 0-3s:   Logo/title card — establishes identity
 * 3-8s:   Core mechanic — player performing the primary action
 * 8-13s:  Reward moment — collecting, leveling up, completing
 * 13-18s: Challenge moment — obstacle, enemy, tension
 * 18-23s: Victory — level complete, stars, celebration
 * 23-28s: Call to action — "Download Free"
 */
export class AppPreviewVideo {

  static generateShotList(gdd: any): VideoShot[] {
    const verb = gdd.coreLoop.primaryVerb;
    const title = gdd.meta.title;

    return [
      {
        durationSeconds: 3,
        description: "Game logo on theme background, character idle animation",
        overlayText: title,
      },
      {
        durationSeconds: 5,
        description: `Player performing core action: ${verb}`,
        captureAction: verb,
        overlayText: undefined,
      },
      {
        durationSeconds: 4,
        description: "Collecting item — show score incrementing, particle effect",
        captureAction: "collect",
        overlayText: undefined,
      },
      {
        durationSeconds: 4,
        description: "Near-miss with obstacle — tension moment, player survives",
        captureAction: "near-miss",
        overlayText: undefined,
      },
      {
        durationSeconds: 4,
        description: "Level complete — stars animation, score total",
        captureAction: "level-complete",
        overlayText: "⭐⭐⭐",
      },
      {
        durationSeconds: 3,
        description: "Call to action card on theme background",
        overlayText: "Free to Download",
      },
    ];
  }

  /**
   * Write the shot list to a readable file the designer can review.
   * Also generates the FFmpeg concat script when recordings are available.
   */
  static async writeProductionGuide(
    projectId: string,
    gdd: any
  ): Promise<void> {
    const shots = this.generateShotList(gdd);
    const outputDir = `projects/${projectId}/store/video`;
    await fs.mkdir(outputDir, { recursive: true });

    const totalSeconds = shots.reduce((s, shot) => s + shot.durationSeconds, 0);

    const guide = `# App Preview Video — ${gdd.meta.title}
Total duration: ${totalSeconds} seconds

## Shot List

${shots.map((s, i) => `### Shot ${i + 1} (${s.durationSeconds}s)
Description: ${s.description}
${s.captureAction ? `Gameplay action: ${s.captureAction}` : ""}
${s.overlayText ? `Text overlay: "${s.overlayText}"` : "No text overlay"}
Recording file: shot-${i + 1}.mp4
`).join("\n")}

## How to Record

1. Run the game in browser: cd projects/${projectId}/game && npm run dev
2. Open localhost:5173 in Chrome
3. For each shot, use Chrome's built-in screen recorder or OBS
4. Name files shot-1.mp4 through shot-${shots.length}.mp4
5. Place in: projects/${projectId}/store/video/
6. Run the assembly script below

## FFmpeg Assembly Script

Save as assemble-video.sh and run once all shots are recorded:

\`\`\`bash
#!/bin/bash
cd projects/${projectId}/store/video

# Create file list for FFmpeg concat
${shots.map((_, i) => `echo "file 'shot-${i + 1}.mp4'">> filelist.txt`).join("\n")}

# Concatenate all shots
ffmpeg -f concat -safe 0 -i filelist.txt \\
  -c:v libx264 -preset slow -crf 18 \\
  -movflags +faststart \\
  -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2" \\
  app-preview-1080x1920.mp4

# Apple requires H.264, 15-30 seconds, 1080x1920 for iPhone portrait
# Google Play accepts MP4, 30 seconds minimum, 320x240 to 3840x2160
\`\`\`

## Music

Use the game's main theme (audio/music/main-theme.mp3) as background.
Fade in at start, fade out last 2 seconds.
Add to FFmpeg command: -i main-theme.mp3 -shortest -af "afade=t=out:st=${totalSeconds - 2}:d=2"
`;

    await fs.writeFile(path.join(outputDir, "production-guide.md"), guide);
    console.log(`Video production guide written to ${outputDir}/production-guide.md`);
  }
}
```

---

## Step 4: Rating Prompt System

Write `projects/{project-id}/game/src/engine/RatingPrompt.ts`:

```typescript
/**
 * Triggers the native app rating prompt at the right emotional moment.
 *
 * Rules:
 * - NEVER show on first session
 * - Only show after a POSITIVE experience (win, not loss)
 * - Only show once per version (iOS requirement)
 * - Only show if player has played at least 3 sessions
 * - Only show if at least 7 days since install
 * - Never show more than 3 times per year (Apple enforces this anyway)
 *
 * The "right moment" is immediately after:
 *   - Completing a level with 3 stars
 *   - Beating a personal best score
 *   - Unlocking a new world or character
 */
export class RatingPrompt {
  private static readonly KEY = "forge_rating_v1";

  private static getState(): RatingState {
    try {
      return JSON.parse(localStorage.getItem(this.KEY) ?? "{}");
    } catch { return {}; }
  }

  private static setState(state: RatingState): void {
    localStorage.setItem(this.KEY, JSON.stringify(state));
  }

  /** Call this when the app starts — increments session count */
  static recordSession(): void {
    const state = this.getState();
    this.setState({
      ...state,
      sessionCount: (state.sessionCount ?? 0) + 1,
      firstSessionAt: state.firstSessionAt ?? Date.now(),
    });
  }

  /** Call this after any positive moment. Returns true if prompt was shown. */
  static async maybePrompt(trigger: "three-stars" | "personal-best" | "unlock"): Promise<boolean> {
    const state = this.getState();

    // Guard conditions
    const sessionCount = state.sessionCount ?? 0;
    const daysSinceInstall = ((Date.now() - (state.firstSessionAt ?? Date.now())) / 86400000);
    const hasPromptedThisVersion = state.promptedVersion === APP_VERSION;

    if (sessionCount < 3) return false;
    if (daysSinceInstall < 7) return false;
    if (hasPromptedThisVersion) return false;

    // Priority: 3-stars is the best moment (player feels accomplished)
    // personal-best is good. unlock is also good.
    // Any of these is sufficient.

    try {
      // Use Capacitor Rate App plugin
      const { RateApp } = await import("capacitor-rate-app");
      await RateApp.requestReview();

      this.setState({
        ...state,
        promptedVersion: APP_VERSION,
        promptedAt: Date.now(),
        promptTrigger: trigger,
      });

      return true;
    } catch {
      // RateApp not available in web/browser preview — ignore
      return false;
    }
  }
}

interface RatingState {
  sessionCount?: number;
  firstSessionAt?: number;
  promptedVersion?: string;
  promptedAt?: number;
  promptTrigger?: string;
}

// App version — inject at build time
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? "1.0.0";
```

Wire into `GameScene.ts` — add to the level complete handler:

```typescript
// In handleLevelComplete():
const { stars } = scoringSystem.onLevelComplete();
if (stars === 3) {
  await RatingPrompt.maybePrompt("three-stars");
}
if (scoringSystem.isNewHighScore) {
  await RatingPrompt.maybePrompt("personal-best");
}
```

---

## Step 5: Write Completion Status

Write `projects/{project-id}/player-experience-store-agent-complete.json`:

```json
{
  "agent": "player-experience-store-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "packages/asset-pipeline/src/MarketingScreenshots.ts",
    "packages/asset-pipeline/src/IconValidator.ts",
    "packages/asset-pipeline/src/AppPreviewVideo.ts",
    "projects/{project-id}/game/src/engine/RatingPrompt.ts",
    "projects/{project-id}/store/video/production-guide.md"
  ],
  "screenshotsGenerated": {
    "iosSlots": 5,
    "androidSlots": 5,
    "deviceSizes": 7
  },
  "iconWarnings": [],
  "ratingPromptTriggers": ["three-stars", "personal-best", "unlock"],
  "nextStep": "Review icon-sizes/icon-57.png to confirm icon reads at small size"
}
```
