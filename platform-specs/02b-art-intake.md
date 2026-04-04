# AGENT SPEC: Vibe Game Designer — Art Intake & Processing
**Agent Name:** art-intake-agent
**Reads:** User uploads + gdd.json
**Writes:** `/projects/{project-id}/assets/processed/` + `character-manifest.json`
**Depends On:** 01-game-design.md complete
**Replaces:** Parts of 02-asset-pipeline.md when user provides their own art
**Next Agent:** 03b-platformer-engine.md (or appropriate genre engine)

---

## Who This Agent Serves

A vibe game designer. They have:
- Drew a character in Procreate, on paper, or found art online
- Maybe have a sprite sheet, maybe just one image
- No idea what "256x256 transparent PNG" means
- Just want their character running in a game

This agent takes whatever they uploaded and makes it game-ready.
It never asks technical questions. It makes decisions and shows previews.

---

## Step 1: Intake Screen (Frontend — what the user sees)

The platform UI shows this screen after the game description is approved.

Build `apps/web/src/pages/ArtIntake.tsx`:

```tsx
/**
 * Art intake wizard — guides user through uploading their character art.
 * Three paths: single image, sprite sheet, or multiple frames.
 * Platform detects which path based on what they upload.
 */
export function ArtIntake({ projectId }: { projectId: string }) {
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [detectedType, setDetectedType] = useState<"single" | "sheet" | "frames" | null>(null);
  const [processing, setProcessing] = useState(false);

  return (
    <div className="max-w-2xl mx-auto p-8">
      <h1 className="text-3xl font-bold mb-2">Add Your Character</h1>
      <p className="text-gray-400 mb-8">
        Upload whatever you have — we'll handle the rest.
      </p>

      {/* Upload zone */}
      <DropZone
        onFilesDropped={(files) => {
          setUploadedFiles(files);
          detectArtType(files).then(setDetectedType);
        }}
        hint="Drag your character art here — any format, any size"
      />

      {/* Detection result */}
      {detectedType && (
        <DetectionResult
          type={detectedType}
          files={uploadedFiles}
          onConfirm={() => processArt(projectId, uploadedFiles, detectedType)}
          onOverride={(newType) => setDetectedType(newType)}
        />
      )}
    </div>
  );
}

/**
 * Detect what type of art the user uploaded.
 * Single image → check if it looks like a sprite sheet (grid pattern)
 * Multiple files → treat as separate animation frames
 */
async function detectArtType(files: File[]): Promise<"single" | "sheet" | "frames"> {
  if (files.length > 1) return "frames";

  // Check if single image has a grid pattern (sprite sheet)
  const img = await loadImage(files[0]);
  const aspectRatio = img.width / img.height;

  // Sprite sheets are typically wide (2:1 or more) or in common grid ratios
  const commonSheetRatios = [2, 3, 4, 8, 0.5, 0.25, 0.125];
  const isLikelySheet = commonSheetRatios.some(r => Math.abs(aspectRatio - r) < 0.1)
    || (img.width > 512 && img.height > 512 && img.width !== img.height);

  return isLikelySheet ? "sheet" : "single";
}
```

Build `apps/web/src/components/art/DetectionResult.tsx`:

```tsx
interface DetectionResultProps {
  type: "single" | "sheet" | "frames";
  files: File[];
  onConfirm: () => void;
  onOverride: (type: "single" | "sheet" | "frames") => void;
}

export function DetectionResult({ type, files, onConfirm, onOverride }: DetectionResultProps) {
  const descriptions = {
    single: {
      title: "Single Character Image",
      description: "We'll create animation frames from your drawing. Your character will come to life automatically.",
      icon: "🎨",
    },
    sheet: {
      title: "Sprite Sheet Detected",
      description: "We can see multiple frames in your image. We'll slice it into individual animations.",
      icon: "📋",
    },
    frames: {
      title: "Multiple Frames",
      description: `You uploaded ${files.length} images. We'll use these as your animation frames.`,
      icon: "🎞️",
    },
  };

  const info = descriptions[type];

  return (
    <div className="mt-6 p-6 bg-gray-900 rounded-2xl border border-gray-700">
      <div className="text-4xl mb-3">{info.icon}</div>
      <h3 className="text-xl font-semibold mb-2">{info.title}</h3>
      <p className="text-gray-400 mb-4">{info.description}</p>

      <div className="flex gap-3">
        <button
          onClick={onConfirm}
          className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 rounded-xl font-semibold"
        >
          Yes, that's right →
        </button>
        <button
          onClick={() => {/* show override options */}}
          className="px-4 py-3 bg-gray-800 hover:bg-gray-700 rounded-xl text-sm"
        >
          That's wrong
        </button>
      </div>
    </div>
  );
}
```

---

## Step 2: Background Removal

Every uploaded character image goes through background removal.
Build `packages/asset-pipeline/src/removeBackground.ts`:

```typescript
import FormData from "form-data";
import fetch from "node-fetch";
import fs from "fs/promises";
import path from "path";

/**
 * Remove background from a character image.
 * Uses remove.bg API (paid but reliable) with fallback to rembg (local, free).
 *
 * Input:  any image file, any background
 * Output: PNG with transparent background, subject centered
 */
export async function removeBackground(
  inputPath: string,
  outputPath: string
): Promise<{ success: boolean; method: string }> {

  // Try remove.bg API first (best quality)
  if (process.env.REMOVEBG_API_KEY) {
    try {
      const result = await removeBackgroundAPI(inputPath, outputPath);
      if (result) return { success: true, method: "remove.bg" };
    } catch (e) {
      console.warn("remove.bg failed, falling back to local rembg:", e);
    }
  }

  // Fallback: rembg Python tool (must be installed: pip install rembg)
  try {
    const { execSync } = require("child_process");
    execSync(`rembg i "${inputPath}" "${outputPath}"`);
    return { success: true, method: "rembg-local" };
  } catch (e) {
    // Last resort: return original with note
    await fs.copyFile(inputPath, outputPath);
    return { success: false, method: "passthrough" };
  }
}

async function removeBackgroundAPI(inputPath: string, outputPath: string): Promise<boolean> {
  const formData = new FormData();
  formData.append("image_file", await fs.readFile(inputPath), path.basename(inputPath));
  formData.append("size", "auto");

  const response = await fetch("https://api.remove.bg/v1.0/removebg", {
    method: "POST",
    headers: { "X-Api-Key": process.env.REMOVEBG_API_KEY! },
    body: formData,
  });

  if (!response.ok) return false;

  const buffer = await response.buffer();
  await fs.writeFile(outputPath, buffer);
  return true;
}
```

---

## Step 3: Scale and Normalize

After background removal, normalize all images to game-ready sizes.
Build `packages/asset-pipeline/src/normalizeSprite.ts`:

```typescript
import sharp from "sharp";

export interface NormalizeOptions {
  targetSize: number;      // Target square size (e.g. 256)
  padding: number;         // Padding % around subject (e.g. 0.1 = 10%)
  backgroundColor: string; // "transparent" or hex color
}

/**
 * Normalize a sprite to game-ready dimensions.
 * - Auto-crops to subject bounding box
 * - Adds padding
 * - Scales to target size
 * - Preserves transparency
 *
 * Input:  any size PNG with transparent background
 * Output: {targetSize}x{targetSize} PNG, subject centered with padding
 */
export async function normalizeSprite(
  inputPath: string,
  outputPath: string,
  options: NormalizeOptions = { targetSize: 256, padding: 0.1, backgroundColor: "transparent" }
): Promise<void> {
  const { targetSize, padding } = options;

  // Get image metadata
  const image = sharp(inputPath);
  const meta = await image.metadata();

  if (!meta.width || !meta.height) throw new Error(`Cannot read image: ${inputPath}`);

  // Trim transparent edges to find actual subject bounds
  const trimmed = await sharp(inputPath).trim().toBuffer({ resolveWithObject: true });

  // Calculate padded size
  const paddingPx = Math.floor(Math.max(trimmed.info.width, trimmed.info.height) * padding);
  const paddedSize = Math.max(trimmed.info.width, trimmed.info.height) + paddingPx * 2;

  // Resize and center on square canvas
  await sharp({
    create: {
      width: paddedSize,
      height: paddedSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }, // transparent
    }
  })
    .composite([{
      input: trimmed.data,
      left: paddingPx + Math.floor((paddedSize - trimmed.info.width) / 2) - paddingPx,
      top: paddingPx + Math.floor((paddedSize - trimmed.info.height) / 2) - paddingPx,
    }])
    .resize(targetSize, targetSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(outputPath);
}
```

---

## Step 4: Sprite Sheet Slicer

When the user uploads a sprite sheet, slice it into individual frames.
Build `packages/asset-pipeline/src/sliceSpriteSheet.ts`:

```typescript
import sharp from "sharp";
import path from "path";
import fs from "fs/promises";

export interface SliceResult {
  frames: string[];      // Paths to extracted frame files
  rows: number;
  cols: number;
  frameWidth: number;
  frameHeight: number;
}

/**
 * Auto-detect grid and slice a sprite sheet into individual frames.
 *
 * Detection strategy:
 * 1. Try common grid sizes (1x4, 1x8, 2x4, 4x4, 4x8, 8x8)
 * 2. Check if each cell has content (not all transparent/white)
 * 3. Use the first configuration that produces valid frames
 *
 * If auto-detection fails, fall back to user-specified grid.
 */
export async function sliceSpriteSheet(
  inputPath: string,
  outputDir: string,
  gridOverride?: { rows: number; cols: number }
): Promise<SliceResult> {
  await fs.mkdir(outputDir, { recursive: true });

  const image = sharp(inputPath);
  const meta = await image.metadata();
  if (!meta.width || !meta.height) throw new Error("Cannot read sprite sheet");

  // Determine grid
  let rows: number, cols: number;
  if (gridOverride) {
    rows = gridOverride.rows;
    cols = gridOverride.cols;
  } else {
    const detected = await detectGrid(inputPath, meta.width, meta.height);
    rows = detected.rows;
    cols = detected.cols;
  }

  const frameWidth = Math.floor(meta.width / cols);
  const frameHeight = Math.floor(meta.height / rows);
  const frames: string[] = [];

  // Extract each frame
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const framePath = path.join(outputDir, `frame-${row}-${col}.png`);

      await sharp(inputPath)
        .extract({
          left: col * frameWidth,
          top: row * frameHeight,
          width: frameWidth,
          height: frameHeight,
        })
        .png()
        .toFile(framePath);

      // Only keep non-empty frames
      const isEmpty = await isFrameEmpty(framePath);
      if (!isEmpty) {
        frames.push(framePath);
      } else {
        await fs.unlink(framePath);
      }
    }
  }

  return { frames, rows, cols, frameWidth, frameHeight };
}

async function detectGrid(
  imagePath: string,
  width: number,
  height: number
): Promise<{ rows: number; cols: number }> {
  // Common sprite sheet configurations, most likely first
  const candidates = [
    { rows: 1, cols: 4 },
    { rows: 1, cols: 6 },
    { rows: 1, cols: 8 },
    { rows: 4, cols: 4 },
    { rows: 4, cols: 8 },
    { rows: 8, cols: 8 },
    { rows: 2, cols: 4 },
    { rows: 3, cols: 4 },
    { rows: 1, cols: 3 },
    { rows: 1, cols: 12 },
  ];

  // Find the candidate where frame dimensions are close to square
  for (const c of candidates) {
    const fw = width / c.cols;
    const fh = height / c.rows;
    const ratio = Math.max(fw, fh) / Math.min(fw, fh);
    // Frames within 2:1 ratio are likely valid
    if (ratio <= 2.5 && fw >= 32 && fh >= 32) return c;
  }

  // Fallback: treat as single row
  return { rows: 1, cols: Math.round(width / height) || 1 };
}

async function isFrameEmpty(framePath: string): Promise<boolean> {
  const { data, info } = await sharp(framePath)
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Check if frame has any non-transparent pixels
  let hasContent = false;
  for (let i = 3; i < data.length; i += 4) { // Alpha channel
    if (data[i] > 10) { hasContent = true; break; }
  }
  return !hasContent;
}
```

---

## Step 5: Animation State Builder UI

After slicing, the user assigns frames to animation states.
This is the key UX moment — the user defines what their character does.

Build `apps/web/src/components/art/AnimationBuilder.tsx`:

```tsx
type AnimationState = "idle" | "run" | "jump" | "fall" | "hurt" | "dead" | "attack" | "custom";

interface FrameAssignment {
  state: AnimationState;
  frames: string[];        // Paths/URLs to frame images
  fps: number;             // Animation speed (frames per second)
  loop: boolean;           // Does this animation loop?
}

/**
 * Visual interface for assigning sprite frames to animation states.
 *
 * Shows:
 * - Left: grid of all extracted frames (thumbnails)
 * - Right: list of animation states with drag-drop targets
 * - Bottom: live preview of selected animation playing
 *
 * User drags frames from left to right to assign them.
 */
export function AnimationBuilder({
  frames,
  genre,
  onComplete,
}: {
  frames: string[];
  genre: string;
  onComplete: (assignments: FrameAssignment[]) => void;
}) {
  // Pre-populate with states relevant to the genre
  const defaultStates = getDefaultStates(genre);
  const [assignments, setAssignments] = useState<FrameAssignment[]>(defaultStates);
  const [previewState, setPreviewState] = useState<AnimationState>("idle");
  const [currentFrame, setCurrentFrame] = useState(0);

  // Live animation preview
  useEffect(() => {
    const stateFrames = assignments.find(a => a.state === previewState)?.frames || [];
    if (stateFrames.length === 0) return;
    const fps = assignments.find(a => a.state === previewState)?.fps || 8;
    const interval = setInterval(() => {
      setCurrentFrame(f => (f + 1) % stateFrames.length);
    }, 1000 / fps);
    return () => clearInterval(interval);
  }, [previewState, assignments]);

  return (
    <div className="flex gap-6 h-screen p-6">

      {/* Left: All frames */}
      <div className="w-64 flex-shrink-0">
        <h3 className="font-semibold mb-3 text-gray-300">Your Frames</h3>
        <p className="text-xs text-gray-500 mb-4">
          Drag frames to the animation states on the right
        </p>
        <div className="grid grid-cols-3 gap-2">
          {frames.map((frame, i) => (
            <div
              key={i}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("frame", frame)}
              className="aspect-square bg-gray-800 rounded-lg overflow-hidden 
                         cursor-grab hover:ring-2 hover:ring-purple-500 transition-all"
            >
              <img src={frame} alt={`Frame ${i}`} className="w-full h-full object-contain" />
              <div className="text-center text-xs text-gray-500">{i + 1}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Animation states */}
      <div className="flex-1 overflow-y-auto">
        <h3 className="font-semibold mb-3 text-gray-300">Animation States</h3>
        <p className="text-xs text-gray-500 mb-4">
          You don't need to fill every state — just the ones your character uses
        </p>
        <div className="space-y-3">
          {assignments.map((anim) => (
            <AnimationSlot
              key={anim.state}
              animation={anim}
              isActive={previewState === anim.state}
              onClick={() => setPreviewState(anim.state)}
              onFrameDropped={(frame) => {
                setAssignments(prev => prev.map(a =>
                  a.state === anim.state
                    ? { ...a, frames: [...a.frames, frame] }
                    : a
                ));
              }}
              onFrameRemoved={(frame) => {
                setAssignments(prev => prev.map(a =>
                  a.state === anim.state
                    ? { ...a, frames: a.frames.filter(f => f !== frame) }
                    : a
                ));
              }}
              onFpsChange={(fps) => {
                setAssignments(prev => prev.map(a =>
                  a.state === anim.state ? { ...a, fps } : a
                ));
              }}
            />
          ))}
        </div>

        {/* Add custom state */}
        <button className="mt-4 w-full py-3 border border-dashed border-gray-600 
                           rounded-xl text-gray-500 hover:border-purple-500 hover:text-purple-400">
          + Add Custom State
        </button>
      </div>

      {/* Preview panel */}
      <div className="w-48 flex-shrink-0">
        <h3 className="font-semibold mb-3 text-gray-300">Preview</h3>
        <div className="aspect-square bg-gray-900 rounded-xl overflow-hidden mb-3 
                        border border-gray-700 flex items-center justify-center">
          {(() => {
            const stateFrames = assignments.find(a => a.state === previewState)?.frames || [];
            return stateFrames.length > 0
              ? <img src={stateFrames[currentFrame % stateFrames.length]}
                     alt="preview"
                     className="w-full h-full object-contain" />
              : <span className="text-gray-600 text-sm">No frames assigned</span>;
          })()}
        </div>
        <div className="flex gap-1 flex-wrap">
          {assignments.filter(a => a.frames.length > 0).map(a => (
            <button
              key={a.state}
              onClick={() => setPreviewState(a.state)}
              className={`text-xs px-2 py-1 rounded-full ${
                previewState === a.state
                  ? "bg-purple-600 text-white"
                  : "bg-gray-800 text-gray-400"
              }`}
            >
              {a.state}
            </button>
          ))}
        </div>

        <button
          onClick={() => onComplete(assignments.filter(a => a.frames.length > 0))}
          className="mt-6 w-full py-3 bg-purple-600 hover:bg-purple-500 
                     rounded-xl font-semibold"
        >
          Done →
        </button>
      </div>
    </div>
  );
}

/** Returns the animation states relevant to each genre */
function getDefaultStates(genre: string): FrameAssignment[] {
  const platformerStates: AnimationState[] = ["idle", "run", "jump", "fall", "hurt", "dead"];
  const runnerStates: AnimationState[] = ["run", "jump", "slide", "hurt", "dead"];
  const puzzleStates: AnimationState[] = ["idle", "happy", "sad", "thinking"];

  const stateList = genre === "platformer" ? platformerStates
    : genre === "runner" ? runnerStates
    : genre === "puzzle" ? puzzleStates
    : ["idle", "active", "hurt"];

  return stateList.map(state => ({
    state,
    frames: [],
    fps: state === "idle" ? 4 : state === "hurt" ? 6 : 8,
    loop: state !== "hurt" && state !== "dead",
  }));
}
```

---

## Step 6: Write the Character Manifest

After the user completes the animation builder, write
`/projects/{project-id}/assets/character-manifest.json`:

```json
{
  "characterName": "player",
  "sourceType": "sheet" ,
  "sourceFile": "uploads/original-sprite.png",
  "sliceResult": {
    "rows": 4,
    "cols": 4,
    "frameWidth": 64,
    "frameHeight": 64,
    "totalFrames": 16
  },
  "animationStates": {
    "idle": {
      "frames": ["processed/idle-0.png"],
      "fps": 4,
      "loop": true
    },
    "run": {
      "frames": [
        "processed/run-0.png",
        "processed/run-1.png",
        "processed/run-2.png",
        "processed/run-3.png"
      ],
      "fps": 8,
      "loop": true
    },
    "jump": {
      "frames": ["processed/jump-0.png"],
      "fps": 8,
      "loop": false
    },
    "fall": {
      "frames": ["processed/fall-0.png"],
      "fps": 8,
      "loop": false
    },
    "hurt": {
      "frames": ["processed/hurt-0.png", "processed/hurt-1.png"],
      "fps": 6,
      "loop": false
    }
  },
  "processedAt": "2026-04-04T14:30:00Z",
  "backgroundRemoved": true,
  "normalizedSize": 256
}
```

The game engine reads this manifest instead of hardcoded asset keys.
This means ANY user's custom character works with the same engine.

---

## Step 7: Engine Must Read Character Manifest

Add to `packages/shared-types/src/character.types.ts`:

```typescript
export interface CharacterManifest {
  characterName: string;
  animationStates: Record<string, {
    frames: string[];
    fps: number;
    loop: boolean;
  }>;
  normalizedSize: number;
}

/**
 * Flexible sprite renderer that works with any character manifest.
 * Replaces hardcoded asset key lookups in the engine.
 */
export class SpriteAnimator {
  private manifest: CharacterManifest;
  private currentState: string = "idle";
  private currentFrame: number = 0;
  private frameTimer: number = 0;
  private onStateEnd?: () => void;

  constructor(manifest: CharacterManifest) {
    this.manifest = manifest;
  }

  setState(state: string, onEnd?: () => void): void {
    if (this.currentState === state) return;
    // Fall back to "idle" if state doesn't exist
    this.currentState = this.manifest.animationStates[state] ? state : "idle";
    this.currentFrame = 0;
    this.frameTimer = 0;
    this.onStateEnd = onEnd;
  }

  update(deltaTime: number): void {
    const anim = this.manifest.animationStates[this.currentState];
    if (!anim || anim.frames.length === 0) return;

    this.frameTimer += deltaTime;
    const frameDuration = 1 / anim.fps;

    if (this.frameTimer >= frameDuration) {
      this.frameTimer = 0;
      if (this.currentFrame < anim.frames.length - 1) {
        this.currentFrame++;
      } else if (anim.loop) {
        this.currentFrame = 0;
      } else {
        this.onStateEnd?.();
      }
    }
  }

  getCurrentFramePath(): string {
    const anim = this.manifest.animationStates[this.currentState];
    return anim?.frames[this.currentFrame] ?? "";
  }
}
```

---

## Step 8: Write Completion Status

Write `/projects/{project-id}/art-intake-agent-complete.json`:

```json
{
  "agent": "art-intake-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "characterManifestPath": "assets/character-manifest.json",
  "framesProcessed": 0,
  "backgroundRemoved": true,
  "animationStatesAssigned": ["idle", "run", "jump", "fall", "hurt"],
  "nextAgent": "03b-platformer-engine.md — engine will read character-manifest.json"
}
```
