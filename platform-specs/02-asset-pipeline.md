# AGENT SPEC: Asset Generation Pipeline
**Agent Name:** asset-pipeline-agent
**Reads:** `/projects/{project-id}/gdd.json`
**Writes:** `/projects/{project-id}/assets/`
**Depends On:** 01-game-design.md complete
**Parallel With:** 07-monetization.md
**Next Agent:** 03-game-engine.md

---

## Your Job

Generate every visual and audio asset the game needs. You call external APIs to create images and audio. You apply the Style Lock system to ensure everything looks like it belongs in the same game. All assets are production-ready — correct sizes, formats, and naming conventions.

---

## Step 1: Read the GDD

Load `/projects/{project-id}/gdd.json`. Extract:
- `artStyle` → drives all image generation prompts
- `audio` → drives all audio generation prompts
- `characters` → determines what sprites to generate
- `mechanics` → determines what gameplay sprites to generate
- `meta.genre` → determines asset checklist

---

## Step 2: Build the Style Lock

Before generating any images, create the Style Lock — a reusable prompt prefix that ensures visual consistency across every asset.

Write to `/projects/{project-id}/assets/style-lock.json`:

```json
{
  "basePrompt": "<constructed from artStyle in GDD>",
  "negativePrompt": "photorealistic, 3D render, dark, gritty, violent, text, watermark, signature",
  "palette": "<hex codes from gdd.artStyle.palette>",
  "style": "<gdd.artStyle.primaryStyle>",
  "mood": "<gdd.artStyle.mood>",
  "referenceGames": "<gdd.artStyle.referenceGames>",
  "aspectRatios": {
    "sprite": "1:1",
    "background": "16:9",
    "icon": "1:1",
    "banner": "2:1"
  },
  "generationSettings": {
    "provider": "fal-ai",
    "model": "fal-ai/flux/dev",
    "steps": 28,
    "guidance": 7.5
  }
}
```

**Base prompt construction rule:**
Combine: `[artStyle.primaryStyle] style, [artStyle.mood] mood, [palette.name] color palette, game art, clean edges, transparent background where noted, [referenceGames] aesthetic`

Example: `"watercolor style, cozy and magical mood, Garden Bloom color palette, mobile game art, clean edges, transparent background where noted, Stardew Valley aesthetic"`

---

## Step 3: Generate Image Assets

Call the fal.ai API for each asset. Use this wrapper pattern:

```typescript
import * as fal from "@fal-ai/serverless-client";

async function generateAsset(
  assetName: string,
  specificPrompt: string,
  styleLock: StyleLock,
  outputPath: string,
  size: { width: number; height: number }
): Promise<string> {
  const fullPrompt = `${styleLock.basePrompt}, ${specificPrompt}`;

  const result = await fal.run("fal-ai/flux/dev", {
    input: {
      prompt: fullPrompt,
      negative_prompt: styleLock.negativePrompt,
      image_size: size,
      num_inference_steps: styleLock.generationSettings.steps,
      guidance_scale: styleLock.generationSettings.guidance,
      num_images: 1,
      enable_safety_checker: true,
    },
  });

  // Download and save to outputPath
  await downloadImage(result.images[0].url, outputPath);
  return outputPath;
}
```

### Asset Checklist by Genre

Generate every asset in the checklist matching `gdd.meta.genre`:

#### ALL GENRES (required for every game)
```
assets/
  ui/
    button-primary.png          512x128   "primary action button, [style]"
    button-secondary.png        512x128   "secondary button, outlined, [style]"
    panel-background.png        512x512   "UI panel background, [style]"
    progress-bar.png            512x64    "horizontal progress bar, filled, [style]"
    coin-icon.png               128x128   "currency coin icon, [style]"
    star-icon.png               128x128   "achievement star, [style]"
    heart-icon.png              128x128   "life/health heart, [style]"
    settings-icon.png           128x128   "gear settings icon, [style]"
    home-icon.png               128x128   "home button icon, [style]"
    play-icon.png               128x128   "play button triangle, [style]"
    pause-icon.png              128x128   "pause button, [style]"
    close-icon.png              128x128   "X close button, [style]"
  backgrounds/
    main-menu-bg.png            1920x1080 "main menu background, [theme], [style]"
    gameplay-bg.png             1920x1080 "gameplay scene background, [theme], [style]"
    level-select-bg.png         1920x1080 "level select screen background, [style]"
  store/
    app-icon.png                1024x1024 "app icon, [title] logo, [style], no text"
    feature-graphic.png         1024x500  "Google Play feature graphic, [title], [theme], [style]"
    screenshot-1.png            1290x2796 "gameplay screenshot mockup, [style]"
```

#### PUZZLE / MATCH-3 ADDITIONAL ASSETS
```
  sprites/
    tile-type-1.png             256x256   "[element1] game tile, [style], transparent bg"
    tile-type-2.png             256x256   "[element2] game tile, [style], transparent bg"
    tile-type-3.png             256x256   "[element3] game tile, [style], transparent bg"
    tile-type-4.png             256x256   "[element4] game tile, [style], transparent bg"
    tile-type-5.png             256x256   "[element5] game tile, [style], transparent bg"
    tile-special-bomb.png       256x256   "explosive special tile, [style], transparent bg"
    tile-special-rainbow.png    256x256   "rainbow wildcard tile, [style], transparent bg"
    tile-locked.png             256x256   "locked blocked tile, [style], transparent bg"
    board-cell-empty.png        256x256   "empty grid cell, [style]"
    board-cell-highlight.png    256x256   "highlighted selected cell, [style]"
    particle-match.png          128x128   "match success particle, [style], transparent bg"
    particle-bonus.png          128x128   "bonus score particle, [style], transparent bg"
```

#### PLATFORMER ADDITIONAL ASSETS
```
  sprites/
    player-idle.png             256x256   "player character idle pose, [style], transparent bg"
    player-run-1.png            256x256   "player character running frame 1, [style], transparent bg"
    player-run-2.png            256x256   "player character running frame 2, [style], transparent bg"
    player-jump.png             256x256   "player character jumping, [style], transparent bg"
    player-hurt.png             256x256   "player character hurt, [style], transparent bg"
    platform-tile.png           256x128   "ground platform tile, [style]"
    platform-tile-end.png       128x128   "platform end cap tile, [style]"
    collectible.png             128x128   "collectible item, [style], transparent bg"
    enemy-idle.png              256x256   "enemy character idle, [style], transparent bg"
```

#### IDLE / SIMULATION ADDITIONAL ASSETS
```
  sprites/
    building-1.png              512x512   "[structure type 1], [style], transparent bg"
    building-2.png              512x512   "[structure type 2], [style], transparent bg"
    building-3.png              512x512   "[structure type 3], [style], transparent bg"
    worker-idle.png             256x256   "worker/character idle, [style], transparent bg"
    resource-1.png              128x128   "[resource type 1] icon, [style], transparent bg"
    resource-2.png              128x128   "[resource type 2] icon, [style], transparent bg"
    resource-3.png              128x128   "[resource type 3] icon, [style], transparent bg"
    progress-indicator.png      256x256   "production progress indicator, [style]"
```

---

## Step 4: Generate Audio Assets

Call the Suno API for music, ElevenLabs or a SFX library API for sound effects.

```typescript
async function generateMusic(
  trackName: string,
  prompt: string,
  durationSeconds: number,
  outputPath: string
): Promise<string> {
  // Suno API call
  const response = await fetch("https://studio-api.suno.ai/api/generate/v2/", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SUNO_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: prompt,
      make_instrumental: true,
      wait_audio: true,
    }),
  });
  // Download and save audio
}
```

### Audio Asset Checklist

```
assets/audio/
  music/
    main-theme.mp3      "looping [mood] [tempo] background music for [genre] mobile game, 
                         [sfxStyle] instruments, no vocals, [referenceGames] inspired"
    gameplay-loop.mp3   "looping [mood] gameplay music, subtle tension, [genre] game"
    level-complete.mp3  "short 3-second victory fanfare, [style], celebratory"
    level-fail.mp3      "short 2-second lose sound, gentle, not harsh"
    menu-ambient.mp3    "soft ambient menu music, [mood], calming"

  sfx/
    tap.mp3             "single tap click sound, [sfxStyle], UI interaction"
    match.mp3           "tile match success sound, satisfying, [sfxStyle]"
    combo.mp3           "combo chain sound, escalating, [sfxStyle]"
    coin-collect.mp3    "currency collect chime, [sfxStyle]"
    level-start.mp3     "level start whoosh or bell, [sfxStyle]"
    button-press.mp3    "button press UI sound, [sfxStyle]"
    error.mp3           "invalid action sound, soft, [sfxStyle]"
    reward.mp3          "reward/unlock sound, [sfxStyle], satisfying"
```

---

## Step 5: Post-Process Assets

After generation, run these processing steps:

```typescript
import sharp from "sharp";

// 1. Optimize all PNGs
async function optimizeImage(inputPath: string): Promise<void> {
  await sharp(inputPath)
    .png({ quality: 90, compressionLevel: 9 })
    .toFile(inputPath.replace(".png", "-optimized.png"));
}

// 2. Generate @2x and @3x variants for iOS
async function generateIOSVariants(basePath: string, baseSize: {w: number, h: number}) {
  await sharp(basePath).resize(baseSize.w * 2, baseSize.h * 2).toFile(basePath.replace(".png", "@2x.png"));
  await sharp(basePath).resize(baseSize.w * 3, baseSize.h * 3).toFile(basePath.replace(".png", "@3x.png"));
}

// 3. Generate asset manifest
async function writeAssetManifest(assetsDir: string): Promise<void> {
  // Walk the assets directory, write assets/manifest.json
  // with { path, type, size, dimensions } for every file
}
```

---

## Step 6: Write Asset Manifest

Write `/projects/{project-id}/assets/manifest.json`:

```json
{
  "generatedAt": "<ISO timestamp>",
  "totalAssets": 0,
  "styleLock": "assets/style-lock.json",
  "assets": {
    "sprites": [],
    "backgrounds": [],
    "ui": [],
    "audio": {
      "music": [],
      "sfx": []
    },
    "store": []
  }
}
```

---

## Step 7: Write Completion Status

Write `/projects/{project-id}/asset-pipeline-agent-complete.json`:

```json
{
  "agent": "asset-pipeline-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "assetsGenerated": 0,
  "totalSizeBytes": 0,
  "nextAgent": "03-game-engine.md"
}
```

---

## Error Handling Rules

- If an API call fails, retry 3 times with exponential backoff
- If an asset fails after 3 retries, generate a placeholder (solid color rectangle with asset name as text) and log the failure
- Never block the pipeline on a single asset failure
- Write failed assets to `/projects/{project-id}/assets/failed-assets.json`
