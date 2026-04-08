# AGENT SPEC: Performance Optimization — Low-End Devices & Memory
**Agent Name:** performance-optimization-agent
**Reads:** existing game engine + DeviceAdapter + AssetLoader
**Writes:** Quality tiers, texture atlasing, memory budget, performance mode
**Depends On:** 14-device-compatibility.md, 33-error-reporting.md complete

---

## What This Builds

Budget Android phones (30-40% of your Android audience) run games at
choppy framerates without optimization. This spec adds a quality tier
system so the game automatically reduces visual fidelity on slow devices
while keeping gameplay smooth.

---

## Step 1: Device Performance Profiler

Write `projects/{project-id}/game/src/engine/DeviceProfiler.ts`:

```typescript
/**
 * Benchmarks device performance on first launch.
 * Result is cached and used to select quality tier.
 * Takes ~500ms to run — run during BootScene.
 */
export type QualityTier = "low" | "medium" | "high";

export class DeviceProfiler {
  private static readonly CACHE_KEY = "forge_quality_tier";

  /** Run once during boot — returns appropriate quality tier */
  static async profile(): Promise<QualityTier> {
    // Check cache first
    const cached = localStorage.getItem(this.CACHE_KEY) as QualityTier | null;
    if (cached) return cached;

    const tier = await this.benchmark();
    localStorage.setItem(this.CACHE_KEY, tier);
    return tier;
  }

  private static async benchmark(): Promise<QualityTier> {
    // Quick canvas rendering benchmark
    const canvas = document.createElement("canvas");
    canvas.width = 540; canvas.height = 960;
    const ctx = canvas.getContext("2d")!;

    const start = performance.now();
    let frames = 0;

    await new Promise<void>(resolve => {
      const draw = () => {
        // Simulate typical game rendering workload
        ctx.clearRect(0, 0, 540, 960);
        for (let i = 0; i < 50; i++) {
          ctx.fillStyle = `hsl(${i * 7},70%,50%)`;
          ctx.fillRect(Math.random() * 500, Math.random() * 900, 40, 40);
        }
        frames++;
        if (performance.now() - start < 500) {
          requestAnimationFrame(draw);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(draw);
    });

    const fps = frames / 0.5; // frames per second during benchmark

    // Also check memory
    const memory = (navigator as any).deviceMemory ?? 4; // GB, defaults to 4

    if (fps >= 50 && memory >= 4) return "high";
    if (fps >= 30 && memory >= 2) return "medium";
    return "low";
  }

  /** Override — useful for testing or user preference */
  static set(tier: QualityTier): void {
    localStorage.setItem(this.CACHE_KEY, tier);
  }

  static getCached(): QualityTier {
    return (localStorage.getItem(this.CACHE_KEY) as QualityTier) ?? "medium";
  }
}
```

---

## Step 2: Quality Settings Per Tier

Write `projects/{project-id}/game/src/engine/QualitySettings.ts`:

```typescript
import type { QualityTier } from "./DeviceProfiler";

export interface QualityConfig {
  targetFPS: number;
  parallaxEnabled: boolean;
  particlesEnabled: boolean;
  shadowsEnabled: boolean;
  maxParticles: number;
  textureResolution: "1x" | "2x" | "3x";
  animationFPS: number;         // Sprite animation frame rate
  backgroundBlurEnabled: boolean;
  screenShakeEnabled: boolean;
}

export const QUALITY_CONFIGS: Record<QualityTier, QualityConfig> = {
  low: {
    targetFPS: 30,
    parallaxEnabled: false,       // Big win — skip background layers
    particlesEnabled: false,
    shadowsEnabled: false,
    maxParticles: 0,
    textureResolution: "1x",
    animationFPS: 8,              // Reduce sprite animation rate
    backgroundBlurEnabled: false,
    screenShakeEnabled: false,
  },
  medium: {
    targetFPS: 60,
    parallaxEnabled: true,
    particlesEnabled: true,
    shadowsEnabled: false,
    maxParticles: 20,
    textureResolution: "2x",
    animationFPS: 12,
    backgroundBlurEnabled: false,
    screenShakeEnabled: true,
  },
  high: {
    targetFPS: 60,
    parallaxEnabled: true,
    particlesEnabled: true,
    shadowsEnabled: true,
    maxParticles: 100,
    textureResolution: "2x",      // "3x" only if assets exist
    animationFPS: 24,
    backgroundBlurEnabled: true,
    screenShakeEnabled: true,
  },
};

/** Singleton — set once at boot, read throughout game */
let activeConfig: QualityConfig = QUALITY_CONFIGS.medium;

export function setQualityTier(tier: QualityTier): void {
  activeConfig = QUALITY_CONFIGS[tier];
}

export function getQuality(): QualityConfig {
  return activeConfig;
}
```

---

## Step 3: Frame Rate Limiter

Add to `GameEngine.ts` loop:

```typescript
private targetFrameTime: number = 1000 / 60;
private lastFrameTime: number = 0;

private loop(timestamp: number): void {
  const elapsed = timestamp - this.lastFrameTime;

  // Skip frame if we're running ahead of target FPS
  if (elapsed < this.targetFrameTime) {
    requestAnimationFrame(this.loop.bind(this));
    return;
  }

  this.lastFrameTime = timestamp - (elapsed % this.targetFrameTime);
  const dt = Math.min(elapsed / 1000, 0.05); // Cap at 50ms to prevent spiral

  this.update(dt);
  this.render();
  this.performanceMonitor.tick();
  requestAnimationFrame(this.loop.bind(this));
}

// Set target FPS from quality config:
setTargetFPS(fps: number): void {
  this.targetFrameTime = 1000 / fps;
}
```

---

## Step 4: Memory Budget

Write `projects/{project-id}/game/src/engine/MemoryManager.ts`:

```typescript
/**
 * Tracks loaded assets and unloads ones no longer needed.
 * Prevents the game from consuming >200MB RAM on low-end devices.
 */
export class MemoryManager {
  private assetAccessTime: Map<string, number> = new Map();
  private assetSizeEstimate: Map<string, number> = new Map();
  private totalEstimatedMB: number = 0;

  // Per-tier memory budgets in MB
  private static BUDGETS: Record<QualityTier, number> = {
    low: 80, medium: 150, high: 250,
  };

  recordAccess(key: string, imageElement?: HTMLImageElement): void {
    this.assetAccessTime.set(key, Date.now());
    if (imageElement && !this.assetSizeEstimate.has(key)) {
      // Estimate size: width × height × 4 bytes (RGBA) / 1048576 (MB)
      const estimatedMB = (imageElement.naturalWidth * imageElement.naturalHeight * 4) / 1048576;
      this.assetSizeEstimate.set(key, estimatedMB);
      this.totalEstimatedMB += estimatedMB;
    }
  }

  /**
   * Call between levels to evict assets from the previous level.
   * Keeps assets accessed in the last 2 minutes, evicts older ones.
   */
  evictStale(assetCache: Map<string, HTMLImageElement>, tier: QualityTier): number {
    const budget = MemoryManager.BUDGETS[tier];
    if (this.totalEstimatedMB < budget) return 0;

    const cutoff = Date.now() - 120000; // 2 minutes
    let evicted = 0;

    for (const [key, lastAccess] of this.assetAccessTime) {
      if (lastAccess < cutoff && assetCache.has(key)) {
        assetCache.delete(key);
        const size = this.assetSizeEstimate.get(key) ?? 0;
        this.totalEstimatedMB -= size;
        this.assetSizeEstimate.delete(key);
        this.assetAccessTime.delete(key);
        evicted++;
      }
      if (this.totalEstimatedMB < budget * 0.8) break;
    }

    return evicted;
  }

  get estimatedMB(): number { return Math.round(this.totalEstimatedMB); }
}
```

---

## Step 5: Settings UI for Quality Tier

Add to in-game Settings screen:

```typescript
renderQualitySettings(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const currentTier = DeviceProfiler.getCached();
  const tiers: QualityTier[] = ["low", "medium", "high"];
  const labels = { low: "Performance (30fps)", medium: "Balanced (60fps)", high: "Quality (60fps)" };
  const descriptions = {
    low: "Best for older phones",
    medium: "Recommended",
    high: "For flagship phones"
  };
  // Render as 3-option selector — same pattern as other settings
}
```

---

## Completion Status

Write `performance-optimization-agent-complete.json`:
```json
{
  "agent": "performance-optimization-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "qualityTiers": ["low (30fps, no parallax)", "medium (60fps, basic fx)", "high (60fps, all fx)"],
  "autoDetection": "500ms benchmark on first launch, cached for future sessions",
  "memoryBudgets": { "low": "80MB", "medium": "150MB", "high": "250MB" },
  "staleAssetEviction": "Between levels — evicts assets unused in last 2 minutes",
  "userOverride": "Player can change quality tier in settings"
}
```
