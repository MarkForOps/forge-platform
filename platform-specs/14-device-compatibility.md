# AGENT SPEC: Device Compatibility Layer
**Agent Name:** device-compat-agent
**Reads:** This file + `gdd.json` (for orientation preference)
**Writes:** `packages/game-runtime/src/DeviceAdapter.ts` + updates `GameEngine.ts`
**Depends On:** 03-game-engine.md complete
**Must Run:** Before any mobile testing — this is a one-time setup per game

---

## The Problem

Android alone has 24,000+ device variants with screens ranging from 720×1280 budget phones to 1440×3200 flagships, plus foldables, tablets, and varying notch/punch-hole positions. iOS has tighter variation but still spans iPhone SE to Pro Max with Dynamic Island.

The solution is a **virtual resolution** — the game always runs at a fixed logical size. The canvas scales to fill the real screen. Touch coordinates are mapped back to logical space. The designer never thinks about pixels.

---

## Step 1: Virtual Resolution Constants

Write `packages/game-runtime/src/resolution.constants.ts`:

```typescript
/**
 * VIRTUAL RESOLUTION — the logical canvas size the game is designed for.
 * All game coordinates, physics, and UI positions use these values.
 * The runtime scales this to fit any real screen.
 */
export const VIRTUAL = {
  /** Portrait games — vertical phone layout */
  PORTRAIT:  { width: 540,  height: 960  },
  /** Landscape games — horizontal layout */
  LANDSCAPE: { width: 960,  height: 540  },
} as const;

/**
 * SUPPORTED DEVICE PROFILES for the in-studio preview switcher.
 * Covers 85%+ of real Android and iOS devices in use.
 */
export const DEVICE_PROFILES = [
  // Android — most common 2025
  { name: "Galaxy S25",          width: 2340, height: 1080, dpr: 3,   notchTop: 0  },
  { name: "Pixel 9",             width: 2424, height: 1080, dpr: 2.8, notchTop: 0  },
  { name: "Galaxy A54",          width: 2340, height: 1080, dpr: 2.5, notchTop: 0  },
  { name: "Budget (HD)",         width: 1280, height: 720,  dpr: 1.5, notchTop: 0  },
  { name: "Tablet 10\"",         width: 2560, height: 1600, dpr: 2,   notchTop: 0  },
  // iOS
  { name: "iPhone 16 Pro Max",   width: 2868, height: 1320, dpr: 3,   notchTop: 59 },
  { name: "iPhone 15",           width: 2532, height: 1170, dpr: 3,   notchTop: 47 },
  { name: "iPhone SE",           width: 1334, height: 750,  dpr: 2,   notchTop: 0  },
] as const;
```

---

## Step 2: DeviceAdapter Class

Write `packages/game-runtime/src/DeviceAdapter.ts`:

```typescript
import { VIRTUAL } from "./resolution.constants";

export type Orientation = "portrait" | "landscape";

export interface SafeArea {
  top: number;    // pixels in logical space
  bottom: number;
  left: number;
  right: number;
}

export interface ScaleInfo {
  scaleX: number;         // physical px per logical unit
  scaleY: number;
  offsetX: number;        // letterbox/pillarbox offset in physical px
  offsetY: number;
  logicalWidth: number;
  logicalHeight: number;
}

/**
 * Adapts the game canvas to any screen size.
 *
 * Usage:
 *   const adapter = new DeviceAdapter(canvas, "portrait");
 *   adapter.apply();
 *   // In input handler:
 *   const logical = adapter.toLogical(touchX, touchY);
 *   // In game loop:
 *   adapter.applyTransform(ctx); // scales ctx to virtual resolution
 */
export class DeviceAdapter {
  private canvas: HTMLCanvasElement;
  private orientation: Orientation;
  private scaleInfo: ScaleInfo = {
    scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0,
    logicalWidth: VIRTUAL.PORTRAIT.width, logicalHeight: VIRTUAL.PORTRAIT.height
  };
  private safeArea: SafeArea = { top: 0, bottom: 0, left: 0, right: 0 };

  constructor(canvas: HTMLCanvasElement, orientation: Orientation) {
    this.canvas = canvas;
    this.orientation = orientation;
    this.apply();

    // Re-apply on resize and orientation change
    window.addEventListener("resize", () => this.apply());
    window.addEventListener("orientationchange", () => {
      setTimeout(() => this.apply(), 100); // small delay for OS to update
    });
  }

  /** Call once on init and on every resize */
  apply(): void {
    const virtual = this.orientation === "portrait" ? VIRTUAL.PORTRAIT : VIRTUAL.LANDSCAPE;
    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;

    // Scale to fit screen while preserving aspect ratio
    const scaleX = screenW / virtual.width;
    const scaleY = screenH / virtual.height;
    const scale = Math.min(scaleX, scaleY);

    // Physical canvas size
    const physW = Math.floor(virtual.width * scale);
    const physH = Math.floor(virtual.height * scale);

    // Center with letterboxing/pillarboxing
    const offsetX = Math.floor((screenW - physW) / 2);
    const offsetY = Math.floor((screenH - physH) / 2);

    // Set canvas physical size (CSS)
    this.canvas.style.position = "fixed";
    this.canvas.style.left = offsetX + "px";
    this.canvas.style.top = offsetY + "px";
    this.canvas.style.width = physW + "px";
    this.canvas.style.height = physH + "px";

    // Set canvas drawing buffer (physical pixels)
    this.canvas.width = physW * dpr;
    this.canvas.height = physH * dpr;

    this.scaleInfo = {
      scaleX: scale * dpr,
      scaleY: scale * dpr,
      offsetX,
      offsetY,
      logicalWidth: virtual.width,
      logicalHeight: virtual.height,
    };

    // Read safe area from CSS env() — handles notch, Dynamic Island, home indicator
    this.readSafeArea(scale);
  }

  private readSafeArea(scale: number): void {
    // Create a probe element to read CSS env() values
    const probe = document.createElement("div");
    probe.style.cssText = `
      position: fixed; pointer-events: none; opacity: 0;
      padding: env(safe-area-inset-top) env(safe-area-inset-right)
               env(safe-area-inset-bottom) env(safe-area-inset-left);
    `;
    document.body.appendChild(probe);
    const style = window.getComputedStyle(probe);

    this.safeArea = {
      top:    parseInt(style.paddingTop)    / scale,
      right:  parseInt(style.paddingRight)  / scale,
      bottom: parseInt(style.paddingBottom) / scale,
      left:   parseInt(style.paddingLeft)   / scale,
    };

    document.body.removeChild(probe);
  }

  /**
   * Convert screen touch/click coordinates to logical game coordinates.
   * Always use this in input handlers.
   */
  toLogical(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: (screenX - this.scaleInfo.offsetX) / (this.scaleInfo.scaleX / (window.devicePixelRatio || 1)),
      y: (screenY - this.scaleInfo.offsetY) / (this.scaleInfo.scaleY / (window.devicePixelRatio || 1)),
    };
  }

  /**
   * Apply DPR scaling transform to canvas context.
   * Call at the start of every render frame.
   */
  applyTransform(ctx: CanvasRenderingContext2D): void {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Safe area in logical units — use for HUD positioning */
  get safe(): SafeArea { return this.safeArea; }

  /** Logical canvas dimensions */
  get logical(): { width: number; height: number } {
    return {
      width: this.scaleInfo.logicalWidth,
      height: this.scaleInfo.logicalHeight,
    };
  }

  /** Current scale factor (for debug display) */
  get scale(): number { return this.scaleInfo.scaleX / (window.devicePixelRatio || 1); }
}
```

---

## Step 3: Update GameEngine to Use DeviceAdapter

Modify `src/engine/GameEngine.ts` — add DeviceAdapter:

```typescript
// ADD to GameEngine constructor:
import { DeviceAdapter } from "../../packages/game-runtime/src/DeviceAdapter";

// In constructor, replace manual canvas setup with:
this.adapter = new DeviceAdapter(canvas, gdd.technicalSpec.orientation ?? "portrait");

// In loop(), replace clearRect with:
this.adapter.applyTransform(this.ctx);
this.ctx.clearRect(0, 0, this.adapter.logical.width, this.adapter.logical.height);
this.currentScene?.render(this.ctx);
```

---

## Step 4: Update InputManager to Use DeviceAdapter

Modify `src/engine/InputManager.ts`:

```typescript
// Add adapter parameter to constructor
constructor(canvas: HTMLCanvasElement, adapter: DeviceAdapter) {
  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    // ALWAYS convert through adapter
    const logical = adapter.toLogical(touch.clientX, touch.clientY);
    this.touchStart = logical;
    this.emit("tap", logical.x, logical.y);
  }, { passive: false });
  // ... same for all other touch/mouse handlers
}
```

---

## Step 5: HUD Safe Area Rules

All HUD elements must respect the safe area. Document the rules in `src/ui/hud.constants.ts`:

```typescript
/**
 * HUD positioning rules.
 * Use adapter.safe values to offset from edges.
 * This prevents UI from hiding behind notches and home indicators.
 */

// WRONG — hardcoded position
// ctx.fillText("Score", 20, 40);

// RIGHT — safe area aware
// ctx.fillText("Score", adapter.safe.left + 20, adapter.safe.top + 40);

// Template for HUD positions (add safe area to all):
export function getHUDPositions(adapter: DeviceAdapter) {
  const { top, bottom, left, right } = adapter.safe;
  const { width, height } = adapter.logical;
  return {
    scoreTopLeft:    { x: left + 20,          y: top + 40    },
    livesTopRight:   { x: width - right - 20,  y: top + 40    },
    pauseTopCenter:  { x: width / 2,           y: top + 40    },
    controlsBottom:  { x: width / 2,           y: height - bottom - 60 },
  };
}
```

---

## Step 6: Orientation Handling in Capacitor

Update `capacitor.config.ts`:

```typescript
// Set orientation from GDD
orientation: gdd.technicalSpec.orientation === "landscape" ? "landscape" : "portrait",
```

Update `android/app/src/main/AndroidManifest.xml`:
```xml
<!-- Portrait games: -->
<activity android:screenOrientation="portrait" ...>
<!-- Landscape games: -->
<activity android:screenOrientation="landscape" ...>
<!-- Both (adapter handles switching): -->
<activity android:screenOrientation="sensor" android:configChanges="orientation|screenSize" ...>
```

When `android:configChanges` is set, Android won't restart the activity on rotation — the DeviceAdapter's resize listener handles it instead.

---

## Step 7: Asset Density (1x/2x/3x)

For pixel art games, generate assets at 3× the logical size and let canvas scale down. For vector-style games, SVG assets look great at any size.

For bitmap assets, write `src/engine/AssetLoader.ts` density selection:

```typescript
/**
 * Load the right resolution asset for the device.
 * Prefers the smallest asset that won't look blurry.
 */
function chooseDensity(logicalSize: number, scale: number, dpr: number): "1x" | "2x" | "3x" {
  const physicalSize = logicalSize * scale * dpr;
  if (physicalSize > 192) return "3x";
  if (physicalSize > 96)  return "2x";
  return "1x";
}

// Asset loading: try 2x first, fall back to 1x
async function loadAsset(key: string): Promise<HTMLImageElement> {
  const dpr = window.devicePixelRatio || 1;
  const suffix = dpr >= 2 ? "@2x" : "";
  const urls = [
    `assets/sprites/${key}${suffix}.png`,
    `assets/sprites/${key}.png`,
  ];
  for (const url of urls) {
    try { return await loadImage(url); }
    catch { continue; }
  }
  throw new Error(`Asset not found: ${key}`);
}
```

---

## Step 8: Write Completion Status

Write `/projects/{project-id}/device-compat-agent-complete.json`:

```json
{
  "agent": "device-compat-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "packages/game-runtime/src/DeviceAdapter.ts",
    "packages/game-runtime/src/resolution.constants.ts",
    "src/ui/hud.constants.ts"
  ],
  "filesModified": [
    "src/engine/GameEngine.ts",
    "src/engine/InputManager.ts",
    "capacitor.config.ts",
    "android/app/src/main/AndroidManifest.xml"
  ],
  "orientationSet": "portrait",
  "virtualResolution": "540x960",
  "devicesSupported": "all Android 8+ and iOS 14+"
}
```
