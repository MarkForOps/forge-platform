# MODULE SPEC: Endless Runner Engine
**Module Name:** runner-engine
**File:** `modules/runner-engine/`
**Used By:** 03-game-engine.md when `gdd.meta.genre === "runner"`
**Registry Key:** `runner-engine`

---

## Before You Start

Check `modules/registry.json`.
If `modules.runner-engine.status === "ready"`, copy from `modules/runner-engine/` into the project and skip to Step 7.

---

## What a Runner Engine Must Do

- World scrolls automatically from right to left at increasing speed
- Player runs in place — only controls are jump and (optionally) slide
- Obstacles generate procedurally ahead of the player
- Collectibles appear on paths the player can reach
- Distance score increases constantly; speed increases over time
- Player dies on obstacle collision or falling into a gap
- High score persisted across sessions
- Works with any character art (reads character-manifest.json)

---

## Step 1: Runner-Specific Types

Write `src/data/runner.types.ts`:

```typescript
export interface RunnerConfig {
  startSpeed: number;        // px/s — initial scroll speed
  maxSpeed: number;          // px/s — speed cap
  speedIncrement: number;    // px/s added per second
  jumpForce: number;         // upward velocity on jump
  gravity: number;           // downward acceleration
  groundY: number;           // y position of ground surface (logical units)
  laneCount: number;         // 1 = single lane, 3 = 3-lane (like Subway Surfers)
  canSlide: boolean;         // whether slide mechanic exists
  gapEnabled: boolean;       // whether gaps in ground appear
}

export interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
  type: "low" | "high" | "gap" | "double";
  assetKey: string;
}

export interface RunnerCollectible {
  x: number;
  y: number;
  type: string;
  value: number;
  collected: boolean;
}

export interface ParallaxLayer {
  x: number;
  imageKey: string;
  scrollFactor: number;   // multiplier of world scroll speed
  width: number;          // image width for seamless looping
}
```

---

## Step 2: Runner Physics Constants

Write `src/mechanics/runner/runner.constants.ts` from `gdd.technicalSpec` and `gdd.meta`:

```typescript
import type { RunnerConfig } from "../../data/runner.types";

/** Default runner config — overridden by GDD values */
export const RUNNER_CONFIG: RunnerConfig = {
  startSpeed: 300,          // px/s
  maxSpeed: 700,            // px/s
  speedIncrement: 8,        // px/s per second
  jumpForce: -680,          // upward velocity
  gravity: 1600,            // downward accel
  groundY: 520,             // logical ground y (out of 960 height)
  laneCount: 1,             // single lane for simple runner
  canSlide: false,          // disabled unless GDD specifies
  gapEnabled: false,        // disabled for beginner-friendly start
};
```

---

## Step 3: Procedural Obstacle Generator

Write `src/mechanics/runner/ObstacleGenerator.ts`:

```typescript
import { RUNNER_CONFIG } from "./runner.constants";
import type { Obstacle } from "../../data/runner.types";

/**
 * Generates obstacles procedurally.
 * Difficulty scales with elapsed distance.
 * Guarantees every obstacle sequence is beatable.
 */
export class ObstacleGenerator {
  private nextSpawnX: number;
  private minGap: number = 400;   // min pixel gap between obstacles
  private maxGap: number = 800;

  constructor(startX: number) {
    this.nextSpawnX = startX + 600; // first obstacle not too soon
  }

  /** Call each frame — returns new obstacles when world scrolls far enough */
  update(worldX: number, speed: number, distance: number): Obstacle[] {
    const spawned: Obstacle[] = [];
    if (worldX + 1080 >= this.nextSpawnX) {
      // Difficulty: more obstacle types and tighter gaps over time
      const difficulty = Math.min(1, distance / 5000);
      const obstacle = this.generateObstacle(this.nextSpawnX, difficulty);
      spawned.push(obstacle);

      // Gap shrinks slightly with difficulty but never below minimum
      const gapRange = this.maxGap - this.minGap;
      const gap = this.maxGap - difficulty * gapRange * 0.5;
      this.nextSpawnX += obstacle.width + gap + Math.random() * 200;
    }
    return spawned;
  }

  private generateObstacle(x: number, difficulty: number): Obstacle {
    // Obstacle type selection based on difficulty
    const types: Array<Obstacle["type"]> = ["low"];
    if (difficulty > 0.2) types.push("low", "high");
    if (difficulty > 0.5) types.push("double");
    if (RUNNER_CONFIG.gapEnabled && difficulty > 0.7) types.push("gap");

    const type = types[Math.floor(Math.random() * types.length)];
    const ground = RUNNER_CONFIG.groundY;

    switch (type) {
      case "low":
        return { x, y: ground - 64, width: 48, height: 64, type, assetKey: "obstacle-low" };
      case "high":
        return { x, y: ground - 140, width: 56, height: 80, type, assetKey: "obstacle-high" };
      case "double":
        return { x, y: ground - 80, width: 80, height: 80, type, assetKey: "obstacle-double" };
      case "gap":
        return { x, y: ground + 20, width: 200, height: 200, type, assetKey: "gap" };
    }
  }
}
```

---

## Step 4: Collectible Generator

Write `src/mechanics/runner/CollectibleGenerator.ts`:

```typescript
import { RUNNER_CONFIG } from "./runner.constants";
import type { RunnerCollectible } from "../../data/runner.types";
import scoringConfig from "../../data/scoring-config.json";

export class CollectibleGenerator {
  private nextSpawnX: number;

  constructor(startX: number) {
    this.nextSpawnX = startX + 300;
  }

  update(worldX: number): RunnerCollectible[] {
    const spawned: RunnerCollectible[] = [];
    if (worldX + 1080 >= this.nextSpawnX) {
      // Line of 3 collectibles floating in the air
      const baseType = Math.random() < 0.15 ? "gem" : "acorn";
      const value = scoringConfig.collectiblePoints[baseType] ?? 10;
      const y = RUNNER_CONFIG.groundY - 100 - Math.random() * 120;

      for (let i = 0; i < 3; i++) {
        spawned.push({
          x: this.nextSpawnX + i * 55,
          y,
          type: baseType,
          value,
          collected: false,
        });
      }
      this.nextSpawnX += 400 + Math.random() * 400;
    }
    return spawned;
  }
}
```

---

## Step 5: RunnerEngine Class

Write `src/mechanics/RunnerEngine.ts`:

```typescript
import { RUNNER_CONFIG } from "./runner/runner.constants";
import { ObstacleGenerator } from "./runner/ObstacleGenerator";
import { CollectibleGenerator } from "./runner/CollectibleGenerator";
import { SpriteAnimator } from "../types/character.types";
import type { CharacterManifest } from "../types/character.types";
import type { Obstacle, RunnerCollectible, ParallaxLayer } from "../data/runner.types";

/** Logical canvas dimensions — scaled to device by GameEngine */
const LOGICAL_W = 540;
const LOGICAL_H = 960;

export class RunnerEngine {
  // Player
  private playerX: number = 120;
  private playerY: number = RUNNER_CONFIG.groundY;
  private playerVY: number = 0;
  private playerW: number = 56;
  private playerH: number = 64;
  private isOnGround: boolean = true;
  private isSliding: boolean = false;
  private isAlive: boolean = true;
  private animator: SpriteAnimator;

  // World
  private worldX: number = 0;
  private speed: number = RUNNER_CONFIG.startSpeed;
  private distance: number = 0;
  private elapsedTime: number = 0;

  // Objects
  private obstacles: Obstacle[] = [];
  private collectibles: RunnerCollectible[] = [];
  private score: number = 0;
  private comboCount: number = 0;

  // Generators
  private obstacleGen: ObstacleGenerator;
  private collectibleGen: CollectibleGenerator;

  // Parallax layers
  private parallaxLayers: ParallaxLayer[] = [
    { x: 0, imageKey: "background-layer-1", scrollFactor: 0.1, width: LOGICAL_W },
    { x: 0, imageKey: "background-layer-2", scrollFactor: 0.3, width: LOGICAL_W },
    { x: 0, imageKey: "background-layer-3", scrollFactor: 0.6, width: LOGICAL_W },
  ];

  constructor(manifest: CharacterManifest) {
    this.playerY = RUNNER_CONFIG.groundY - this.playerH;
    this.animator = new SpriteAnimator(manifest);
    this.animator.setState("run");
    this.obstacleGen = new ObstacleGenerator(0);
    this.collectibleGen = new CollectibleGenerator(0);
  }

  /** Called by input system when player taps jump */
  jump(): void {
    if (!this.isAlive) return;
    if (this.isOnGround) {
      this.playerVY = RUNNER_CONFIG.jumpForce;
      this.isOnGround = false;
      this.animator.setState("jump");
    }
  }

  /** Called by input system when player holds slide */
  slide(active: boolean): void {
    if (!this.isAlive) return;
    this.isSliding = active && RUNNER_CONFIG.canSlide;
  }

  update(deltaTime: number): void {
    if (!this.isAlive) return;

    this.elapsedTime += deltaTime;

    // Increase speed over time
    this.speed = Math.min(
      RUNNER_CONFIG.maxSpeed,
      RUNNER_CONFIG.startSpeed + RUNNER_CONFIG.speedIncrement * this.elapsedTime
    );

    // Scroll world
    const dx = this.speed * deltaTime;
    this.worldX += dx;
    this.distance += dx;
    this.score = Math.floor(this.distance / 10);

    // Parallax
    for (const layer of this.parallaxLayers) {
      layer.x -= dx * layer.scrollFactor;
      if (layer.x <= -layer.width) layer.x += layer.width;
    }

    // Player gravity
    if (!this.isOnGround) {
      this.playerVY += RUNNER_CONFIG.gravity * deltaTime;
      this.playerY += this.playerVY * deltaTime;
    }

    // Ground collision
    const groundY = RUNNER_CONFIG.groundY - this.playerH;
    if (this.playerY >= groundY) {
      this.playerY = groundY;
      this.playerVY = 0;
      this.isOnGround = true;
      if (this.animator.currentState === "jump" || this.animator.currentState === "fall") {
        this.animator.setState("run");
      }
    }

    // Spawn new obstacles and collectibles
    this.obstacles.push(...this.obstacleGen.update(this.worldX, this.speed, this.distance));
    this.collectibles.push(...this.collectibleGen.update(this.worldX));

    // Move obstacles and collectibles with world scroll
    for (const obs of this.obstacles) obs.x -= dx;
    for (const col of this.collectibles) col.x -= dx;

    // Cleanup off-screen objects
    this.obstacles = this.obstacles.filter(o => o.x + o.width > -100);
    this.collectibles = this.collectibles.filter(c => c.x > -100);

    // Collision detection
    this.checkObstacleCollisions();
    this.checkCollectiblePickup();

    // Animate
    this.animator.update(deltaTime);
  }

  private checkObstacleCollisions(): void {
    const px = this.playerX, py = this.playerY;
    const pw = this.playerW * 0.8, ph = this.isSliding ? this.playerH * 0.5 : this.playerH;
    const offsetX = this.playerW * 0.1;

    for (const obs of this.obstacles) {
      if (obs.type === "gap") {
        // Gap kills player if they fall through
        if (px + pw > obs.x && px < obs.x + obs.width && this.isOnGround) {
          this.die();
          return;
        }
        continue;
      }

      const collides =
        px + offsetX < obs.x + obs.width &&
        px + offsetX + pw > obs.x &&
        py < obs.y + obs.height &&
        py + ph > obs.y;

      if (collides) { this.die(); return; }
    }
  }

  private checkCollectiblePickup(): void {
    for (const col of this.collectibles) {
      if (col.collected) continue;
      if (
        this.playerX < col.x + 32 &&
        this.playerX + this.playerW > col.x &&
        this.playerY < col.y + 32 &&
        this.playerY + this.playerH > col.y
      ) {
        col.collected = true;
        this.comboCount++;
        const multiplier = this.comboCount >= 5 ? 2 : 1;
        this.score += col.value * multiplier;
      }
    }
  }

  private die(): void {
    this.isAlive = false;
    this.animator.setState("hurt");
  }

  render(ctx: CanvasRenderingContext2D, assets: Map<string, HTMLImageElement>): void {
    // Parallax backgrounds
    for (const layer of this.parallaxLayers) {
      const img = assets.get(layer.imageKey);
      if (!img) continue;
      ctx.drawImage(img, layer.x, 0, LOGICAL_W, LOGICAL_H);
      ctx.drawImage(img, layer.x + LOGICAL_W, 0, LOGICAL_W, LOGICAL_H);
    }

    // Ground line
    ctx.fillStyle = "#3a5c35";
    ctx.fillRect(0, RUNNER_CONFIG.groundY, LOGICAL_W, LOGICAL_H - RUNNER_CONFIG.groundY);

    // Obstacles
    for (const obs of this.obstacles) {
      if (obs.type === "gap") continue;
      const img = assets.get(obs.assetKey);
      if (img) ctx.drawImage(img, obs.x, obs.y, obs.width, obs.height);
      else {
        ctx.fillStyle = "#cc3333";
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
      }
    }

    // Collectibles
    for (const col of this.collectibles) {
      if (col.collected) continue;
      const img = assets.get(col.type);
      if (img) ctx.drawImage(img, col.x, col.y, 32, 32);
      else {
        ctx.fillStyle = col.type === "gem" ? "#8b5cf6" : "#fbbf24";
        ctx.beginPath();
        ctx.arc(col.x + 16, col.y + 16, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player
    const framePath = this.animator.getCurrentFramePath();
    const playerImg = assets.get(framePath) || assets.get("player-run-1");
    if (playerImg) {
      if (this.isSliding) {
        ctx.save();
        ctx.translate(this.playerX + this.playerW / 2, this.playerY + this.playerH);
        ctx.scale(1, 0.5);
        ctx.drawImage(playerImg, -this.playerW / 2, -this.playerH, this.playerW, this.playerH);
        ctx.restore();
      } else {
        ctx.drawImage(playerImg, this.playerX, this.playerY, this.playerW, this.playerH);
      }
    }

    // HUD score
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(0, 0, LOGICAL_W, 60);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText(this.score.toString(), LOGICAL_W / 2, 40);
    ctx.font = "13px Arial";
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(`BEST: ${this.highScore}`, LOGICAL_W / 2, 56);
  }

  get isGameOver(): boolean { return !this.isAlive; }
  get currentScore(): number { return this.score; }
  get highScore(): number {
    return Math.max(this.score, parseInt(localStorage.getItem("runnerHighScore") ?? "0"));
  }
  saveHighScore(): void {
    localStorage.setItem("runnerHighScore", Math.max(this.score, this.highScore).toString());
  }
}
```

---

## Step 6: Runner Input (Tap = Jump)

Write `src/engine/RunnerControls.ts`:

```typescript
/**
 * Runner controls: tap anywhere = jump, hold bottom = slide.
 * Simpler than platformer — no D-pad needed.
 */
export class RunnerControls {
  private jumpCallback: () => void;
  private slideCallback: (active: boolean) => void;
  private slideZoneY: number; // bottom 20% of screen = slide zone

  constructor(
    canvas: HTMLCanvasElement,
    onJump: () => void,
    onSlide: (active: boolean) => void,
    canvasHeight: number
  ) {
    this.jumpCallback = onJump;
    this.slideCallback = onSlide;
    this.slideZoneY = canvasHeight * 0.8;

    canvas.addEventListener("touchstart", (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      const y = (touch.clientY - rect.top) / rect.height * canvasHeight;
      if (y > this.slideZoneY) this.slideCallback(true);
      else this.jumpCallback();
    }, { passive: false });

    canvas.addEventListener("touchend", (e) => {
      e.preventDefault();
      this.slideCallback(false);
    }, { passive: false });

    // Keyboard for desktop testing
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code === "ArrowUp") this.jumpCallback();
      if (e.code === "ArrowDown") this.slideCallback(true);
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "ArrowDown") this.slideCallback(false);
    });
  }
}
```

---

## Step 7: Register Module

Update `modules/registry.json`:
```json
"runner-engine": {
  "status": "ready",
  "path": "modules/runner-engine/",
  "files": ["RunnerEngine.ts", "RunnerControls.ts", "ObstacleGenerator.ts", "CollectibleGenerator.ts", "runner.constants.ts", "runner.types.ts"],
  "description": "Endless runner with procedural obstacles, parallax, collectibles, speed scaling",
  "builtInProject": "{project-id}",
  "lastUpdated": "{ISO timestamp}"
}
```

Copy files to `modules/runner-engine/`:
```bash
mkdir -p modules/runner-engine
cp projects/{project-id}/game/src/mechanics/RunnerEngine.ts modules/runner-engine/
cp projects/{project-id}/game/src/mechanics/runner/ modules/runner-engine/ -r
cp projects/{project-id}/game/src/engine/RunnerControls.ts modules/runner-engine/
```

---

## Step 8: Write Completion Status

Write `modules/runner-engine/module-complete.json`:
```json
{
  "module": "runner-engine",
  "status": "ready",
  "timestamp": "{ISO timestamp}",
  "knownLimitations": [
    "Single lane only — multi-lane (Subway Surfers style) not yet implemented",
    "No power-ups system yet",
    "No boss obstacles"
  ],
  "futureModules": ["11b-runner-multilane.md for 3-lane runner"]
}
```
