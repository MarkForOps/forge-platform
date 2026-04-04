# MODULE SPEC: Platformer Engine
**Module Name:** platformer-engine
**File:** `modules/platformer-engine/PlatformerEngine.ts`
**Used By:** 03-game-engine.md when `gdd.meta.genre === "platformer"`
**Registry Key:** `platformer-engine`

---

## Before You Start

Check `modules/registry.json`.
If `modules.platformer-engine.status === "ready"`, do this instead:
```bash
cp -r modules/platformer-engine/ projects/{project-id}/game/src/mechanics/
```
Then skip to Step 8 (configure for this project's GDD).

If status is `"pending"`, build it fresh and then register it.

---

## What a Platformer Engine Must Do

- Player moves left/right with continuous input (not tap)
- Player jumps with a jump button — jump height varies with hold duration
- Gravity pulls player down every frame
- Tiles block movement — player stands on platforms, bonks on ceilings
- One-way platforms (player can jump up through them, lands on top)
- Camera follows player, clamped to level bounds
- Parallax background layers scroll at different speeds
- Collectibles (acorns, coins, etc.) are picked up on contact
- Enemies patrol and hurt the player on contact
- Player has lives — lose a life on enemy contact or falling off screen
- Level ends when player reaches the exit

---

## Step 1: Define the Tilemap Format

Every platformer level is a tilemap. Write `src/data/tilemap.types.ts`:

```typescript
/**
 * Tile IDs used in level data arrays.
 * 0 = empty air
 * 1 = solid ground tile
 * 2 = platform tile (one-way — can jump through from below)
 * 3 = hazard tile (kills player on contact — spikes etc.)
 * 4 = exit tile (level complete on contact)
 */
export const TILE = {
  AIR: 0,
  SOLID: 1,
  PLATFORM: 2, // One-way
  HAZARD: 3,
  EXIT: 4,
} as const;

export type TileId = typeof TILE[keyof typeof TILE];

export interface PlatformerLevel {
  id: number;
  name: string;
  /** 2D array — rows top to bottom, columns left to right */
  tiles: TileId[][];
  /** Tile size in pixels at 1x scale */
  tileSize: number;
  /** Player starting position in tile coordinates */
  playerStart: { col: number; row: number };
  /** Collectibles placed in the level */
  collectibles: Array<{ col: number; row: number; type: string; value: number }>;
  /** Enemies placed in the level */
  enemies: Array<{
    col: number;
    row: number;
    type: "patrol" | "static" | "chaser";
    patrolRange: number; // tiles left and right
    speed: number;       // pixels per second
  }>;
  /** Background parallax layers */
  parallaxLayers: Array<{
    imageKey: string;   // asset key e.g. "background-layer-1"
    scrollFactor: number; // 0 = fixed, 0.5 = half speed, 1 = same as camera
  }>;
  /** Par time in seconds (for star rating) */
  parTime: number;
  /** Music track key */
  musicKey: string;
}
```

---

## Step 2: Generate Level Data From GDD

Read `gdd.levels` and generate all levels. Write `src/data/levels.ts`:

```typescript
import { PlatformerLevel, TILE } from "./tilemap.types";

/**
 * Generates platformer level data from the GDD configuration.
 * Difficulty scales with level number.
 * All levels are procedurally generated but deterministic (seeded).
 */
export function generatePlatformerLevels(
  totalCount: number,
  theme: string,
  difficultyRamp: "gentle" | "medium" | "steep"
): PlatformerLevel[] {
  return Array.from({ length: totalCount }, (_, i) =>
    generateLevel(i + 1, totalCount, theme, difficultyRamp)
  );
}

function generateLevel(
  levelNum: number,
  totalLevels: number,
  theme: string,
  difficultyRamp: "gentle" | "medium" | "steep"
): PlatformerLevel {
  const difficulty = levelNum / totalLevels; // 0 to 1

  // Scale parameters with difficulty
  const rampMultiplier = { gentle: 0.5, medium: 1.0, steep: 1.5 }[difficultyRamp];
  const gapWidth = Math.floor(2 + difficulty * 3 * rampMultiplier);
  const platformHeight = Math.floor(2 + difficulty * 4 * rampMultiplier);
  const enemyCount = Math.floor(difficulty * 5 * rampMultiplier);
  const collectibleCount = Math.floor(5 + (1 - difficulty) * 10);

  // Level is 30 columns wide, 16 rows tall (grows with difficulty)
  const cols = 30 + Math.floor(difficulty * 20);
  const rows = 16;
  const tileSize = 64;

  // Generate tile grid
  const tiles: number[][] = Array.from({ length: rows }, () =>
    Array(cols).fill(TILE.AIR)
  );

  // Ground row
  for (let c = 0; c < cols; c++) {
    tiles[rows - 1][c] = TILE.SOLID;
    tiles[rows - 2][c] = TILE.SOLID;
  }

  // Generate platforms using seed based on level number
  const platforms = generatePlatforms(levelNum, cols, rows, gapWidth, platformHeight);
  platforms.forEach(p => {
    for (let c = p.col; c < p.col + p.width; c++) {
      if (c < cols) tiles[p.row][c] = p.oneWay ? TILE.PLATFORM : TILE.SOLID;
    }
  });

  // Place exit at end
  tiles[rows - 3][cols - 2] = TILE.EXIT;

  // Place hazards
  const hazardCount = Math.floor(difficulty * 4 * rampMultiplier);
  for (let h = 0; h < hazardCount; h++) {
    const col = Math.floor(cols * 0.3 + (cols * 0.6 * h / hazardCount));
    tiles[rows - 3][col] = TILE.HAZARD;
  }

  // Generate collectibles on platforms
  const collectibles = generateCollectibles(platforms, collectibleCount, levelNum);

  // Generate enemies
  const enemies = generateEnemies(platforms, enemyCount, levelNum, difficulty);

  return {
    id: levelNum,
    name: `Level ${levelNum}`,
    tiles,
    tileSize,
    playerStart: { col: 2, row: rows - 3 },
    collectibles,
    enemies,
    parallaxLayers: [
      { imageKey: "background-layer-1", scrollFactor: 0.1 },
      { imageKey: "background-layer-2", scrollFactor: 0.3 },
      { imageKey: "background-layer-3", scrollFactor: 0.6 },
    ],
    parTime: 60 + levelNum * 15,
    musicKey: "gameplay-loop",
  };
}

interface PlatformSegment {
  col: number; row: number; width: number; oneWay: boolean;
}

function generatePlatforms(
  seed: number, cols: number, rows: number,
  gapWidth: number, maxHeight: number
): PlatformSegment[] {
  // Simple deterministic platform generation
  const platforms: PlatformSegment[] = [];
  let col = 6;
  let currentRow = rows - 4;

  while (col < cols - 6) {
    const width = 3 + (seed * col) % 4;
    const heightChange = ((seed + col) % (maxHeight * 2 + 1)) - maxHeight;
    currentRow = Math.max(4, Math.min(rows - 4, currentRow + heightChange));

    platforms.push({
      col, row: currentRow,
      width: Math.min(width, cols - col - 2),
      oneWay: currentRow < rows - 5
    });

    col += width + gapWidth + (seed % 2);
  }

  return platforms;
}

function generateCollectibles(
  platforms: PlatformSegment[],
  count: number,
  seed: number
): PlatformerLevel["collectibles"] {
  const collectibles: PlatformerLevel["collectibles"] = [];
  platforms.forEach((p, i) => {
    if (collectibles.length >= count) return;
    if ((seed + i) % 2 === 0) {
      const midCol = p.col + Math.floor(p.width / 2);
      collectibles.push({ col: midCol, row: p.row - 1, type: "acorn", value: 10 });
    }
  });
  return collectibles;
}

function generateEnemies(
  platforms: PlatformSegment[],
  count: number,
  seed: number,
  difficulty: number
): PlatformerLevel["enemies"] {
  const enemies: PlatformerLevel["enemies"] = [];
  platforms.forEach((p, i) => {
    if (enemies.length >= count) return;
    if (p.width >= 4 && (seed + i) % 3 === 0) {
      enemies.push({
        col: p.col + 1,
        row: p.row - 1,
        type: difficulty > 0.6 ? "chaser" : "patrol",
        patrolRange: Math.floor(p.width / 2),
        speed: 60 + difficulty * 40,
      });
    }
  });
  return enemies;
}

// Generate levels when module loads
// This is called by the game engine with values from the GDD
export const PLATFORMER_LEVELS: PlatformerLevel[] = [];
// Populated at runtime: PLATFORMER_LEVELS.push(...generatePlatformerLevels(...))
```

---

## Step 3: Physics Constants

Write `src/mechanics/platformer/physics.constants.ts`:

```typescript
/**
 * Physics constants for the platformer.
 * All values are in pixels per second (velocity) or pixels per second² (acceleration).
 * Tuned for a 60fps mobile game at 1080x1920 resolution.
 * Scale proportionally if using different resolution.
 */
export const PHYSICS = {
  /** Downward acceleration every frame */
  GRAVITY: 1800,

  /** Horizontal movement speed */
  MOVE_SPEED: 280,

  /** Initial vertical velocity on jump (negative = upward) */
  JUMP_FORCE: -720,

  /** If jump button held, apply this extra upward force per second */
  JUMP_HOLD_FORCE: -400,

  /** Maximum duration jump hold is applied (seconds) */
  JUMP_HOLD_MAX_TIME: 0.2,

  /** Maximum downward velocity (terminal velocity) */
  TERMINAL_VELOCITY: 1200,

  /** Horizontal deceleration when no input (friction) */
  FRICTION: 600,

  /** How many frames of coyote time (can jump after walking off edge) */
  COYOTE_FRAMES: 6,

  /** How many frames jump is buffered (pressed before landing) */
  JUMP_BUFFER_FRAMES: 8,
} as const;
```

---

## Step 4: Write the PlatformerEngine

Write `src/mechanics/PlatformerEngine.ts`:

```typescript
import { PHYSICS } from "./platformer/physics.constants";
import { TILE, PlatformerLevel, TileId } from "../data/tilemap.types";
import type { AssetLoader } from "../engine/AssetLoader";
import type { InputManager } from "../engine/InputManager";

interface PlayerState {
  x: number;           // pixels from left of world
  y: number;           // pixels from top of world
  vx: number;          // horizontal velocity px/s
  vy: number;          // vertical velocity px/s
  width: number;
  height: number;
  onGround: boolean;
  facingRight: boolean;
  jumpHoldTime: number;
  coyoteFrames: number;
  jumpBufferFrames: number;
  animFrame: number;
  animTimer: number;
  state: "idle" | "run" | "jump" | "fall" | "hurt" | "dead";
  lives: number;
  invincibleFrames: number;
}

interface Enemy {
  x: number; y: number;
  vx: number; vy: number;
  width: number; height: number;
  type: "patrol" | "static" | "chaser";
  patrolStartX: number;
  patrolRange: number;
  speed: number;
  facingRight: boolean;
  alive: boolean;
}

interface Collectible {
  x: number; y: number;
  width: number; height: number;
  type: string;
  value: number;
  collected: boolean;
}

/**
 * Complete 2D platformer engine.
 * Handles physics, collision, camera, enemies, and collectibles.
 */
export class PlatformerEngine {
  private level: PlatformerLevel;
  private player: PlayerState;
  private enemies: Enemy[];
  private collectibles: Collectible[];
  private cameraX: number = 0;
  private cameraY: number = 0;
  private score: number = 0;
  private timer: number = 0;
  private isComplete: boolean = false;
  private isFailed: boolean = false;

  // Virtual button state (set by InputManager)
  private inputLeft: boolean = false;
  private inputRight: boolean = false;
  private inputJump: boolean = false;
  private inputJumpJustPressed: boolean = false;

  constructor(level: PlatformerLevel, startingLives: number = 3) {
    this.level = level;
    const tileSize = level.tileSize;

    this.player = {
      x: level.playerStart.col * tileSize + tileSize / 4,
      y: level.playerStart.row * tileSize,
      vx: 0, vy: 0,
      width: tileSize * 0.75,
      height: tileSize * 0.9,
      onGround: false,
      facingRight: true,
      jumpHoldTime: 0,
      coyoteFrames: 0,
      jumpBufferFrames: 0,
      animFrame: 0,
      animTimer: 0,
      state: "idle",
      lives: startingLives,
      invincibleFrames: 0,
    };

    this.enemies = level.enemies.map(e => ({
      x: e.col * tileSize,
      y: e.row * tileSize,
      vx: -e.speed,
      vy: 0,
      width: tileSize * 0.8,
      height: tileSize * 0.8,
      type: e.type,
      patrolStartX: e.col * tileSize,
      patrolRange: e.patrolRange * tileSize,
      speed: e.speed,
      facingRight: false,
      alive: true,
    }));

    this.collectibles = level.collectibles.map(c => ({
      x: c.col * tileSize + tileSize * 0.1,
      y: c.row * tileSize + tileSize * 0.1,
      width: tileSize * 0.8,
      height: tileSize * 0.8,
      type: c.type,
      value: c.value,
      collected: false,
    }));
  }

  /** Called by InputManager when buttons change state */
  setInput(left: boolean, right: boolean, jump: boolean): void {
    this.inputJumpJustPressed = jump && !this.inputJump;
    this.inputLeft = left;
    this.inputRight = right;
    this.inputJump = jump;
  }

  /** Main update — call every frame with deltaTime in seconds */
  update(deltaTime: number): void {
    if (this.isComplete || this.isFailed) return;

    this.timer += deltaTime;
    this.updatePlayer(deltaTime);
    this.updateEnemies(deltaTime);
    this.checkCollectibles();
    this.checkHazards();
    this.updateCamera();
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    if (p.state === "dead") return;

    // Invincibility countdown
    if (p.invincibleFrames > 0) p.invincibleFrames--;

    // Horizontal movement
    if (this.inputLeft) {
      p.vx = Math.max(p.vx - PHYSICS.MOVE_SPEED * dt * 10, -PHYSICS.MOVE_SPEED);
      p.facingRight = false;
    } else if (this.inputRight) {
      p.vx = Math.min(p.vx + PHYSICS.MOVE_SPEED * dt * 10, PHYSICS.MOVE_SPEED);
      p.facingRight = true;
    } else {
      // Friction
      if (p.vx > 0) p.vx = Math.max(0, p.vx - PHYSICS.FRICTION * dt);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + PHYSICS.FRICTION * dt);
    }

    // Jump buffer
    if (this.inputJumpJustPressed) p.jumpBufferFrames = PHYSICS.JUMP_BUFFER_FRAMES;
    if (p.jumpBufferFrames > 0) p.jumpBufferFrames--;

    // Coyote time
    if (p.onGround) p.coyoteFrames = PHYSICS.COYOTE_FRAMES;
    else if (p.coyoteFrames > 0) p.coyoteFrames--;

    // Jump initiation
    if (p.jumpBufferFrames > 0 && p.coyoteFrames > 0) {
      p.vy = PHYSICS.JUMP_FORCE;
      p.onGround = false;
      p.coyoteFrames = 0;
      p.jumpBufferFrames = 0;
      p.jumpHoldTime = 0;
    }

    // Jump hold (variable jump height)
    if (this.inputJump && p.vy < 0 && p.jumpHoldTime < PHYSICS.JUMP_HOLD_MAX_TIME) {
      p.vy += PHYSICS.JUMP_HOLD_FORCE * dt;
      p.jumpHoldTime += dt;
    }

    // Gravity
    p.vy = Math.min(p.vy + PHYSICS.GRAVITY * dt, PHYSICS.TERMINAL_VELOCITY);

    // Move and collide
    p.onGround = false;
    this.moveAndCollide(p, p.vx * dt, 0);
    this.moveAndCollide(p, 0, p.vy * dt);

    // World bounds
    const worldWidth = this.level.tiles[0].length * this.level.tileSize;
    p.x = Math.max(0, Math.min(p.x, worldWidth - p.width));

    // Fell off screen
    const worldHeight = this.level.tiles.length * this.level.tileSize;
    if (p.y > worldHeight + 200) {
      this.hurtPlayer();
    }

    // Update animation state
    this.updatePlayerAnimation(p, dt);
  }

  /**
   * Move entity by dx,dy and resolve collisions with tilemap.
   * Separates horizontal and vertical to allow sliding along walls.
   */
  private moveAndCollide(
    entity: { x: number; y: number; width: number; height: number; vy: number; onGround?: boolean },
    dx: number,
    dy: number
  ): void {
    entity.x += dx;
    entity.y += dy;

    const tileSize = this.level.tileSize;
    const tiles = this.level.tiles;

    // Get tiles overlapping the entity's bounding box
    const left = Math.floor(entity.x / tileSize);
    const right = Math.floor((entity.x + entity.width - 1) / tileSize);
    const top = Math.floor(entity.y / tileSize);
    const bottom = Math.floor((entity.y + entity.height - 1) / tileSize);

    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        if (row < 0 || row >= tiles.length || col < 0 || col >= tiles[0].length) continue;
        const tile = tiles[row][col] as TileId;

        const isSolid = tile === TILE.SOLID;
        // One-way platform: only solid when moving down and entity was above it
        const isPlatform = tile === TILE.PLATFORM && dy > 0 &&
          (entity.y + entity.height - dy) <= row * tileSize;

        if (isSolid || isPlatform) {
          const tileLeft = col * tileSize;
          const tileRight = tileLeft + tileSize;
          const tileTop = row * tileSize;
          const tileBottom = tileTop + tileSize;

          if (dx > 0) { // Moving right — push left
            entity.x = tileLeft - entity.width;
          } else if (dx < 0) { // Moving left — push right
            entity.x = tileRight;
          } else if (dy > 0) { // Moving down — land on top
            entity.y = tileTop - entity.height;
            entity.vy = 0;
            if ("onGround" in entity) entity.onGround = true;
          } else if (dy < 0) { // Moving up — bonk head
            entity.y = tileBottom;
            entity.vy = 0;
          }
        }
      }
    }
  }

  private updatePlayerAnimation(p: PlayerState, dt: number): void {
    p.animTimer += dt;
    if (!p.onGround) {
      p.state = p.vy < 0 ? "jump" : "fall";
    } else if (Math.abs(p.vx) > 20) {
      p.state = "run";
      if (p.animTimer > 0.1) { p.animFrame = (p.animFrame + 1) % 4; p.animTimer = 0; }
    } else {
      p.state = "idle";
      p.animFrame = 0;
    }
  }

  private updateEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      if (enemy.type === "patrol") {
        enemy.x += enemy.vx * dt;
        // Reverse at patrol bounds
        if (enemy.x < enemy.patrolStartX - enemy.patrolRange || enemy.x > enemy.patrolStartX + enemy.patrolRange) {
          enemy.vx *= -1;
          enemy.facingRight = !enemy.facingRight;
        }
      } else if (enemy.type === "chaser") {
        // Move toward player
        const dx = this.player.x - enemy.x;
        enemy.vx = dx > 0 ? enemy.speed : -enemy.speed;
        enemy.facingRight = dx > 0;
        enemy.x += enemy.vx * dt;
      }

      // Gravity on enemies too
      enemy.vy = Math.min(enemy.vy + PHYSICS.GRAVITY * dt, PHYSICS.TERMINAL_VELOCITY);
      this.moveAndCollide(enemy, 0, enemy.vy * dt);

      // Check if enemy hit the player
      if (this.player.invincibleFrames === 0 && this.overlaps(this.player, enemy)) {
        this.hurtPlayer();
      }
    }
  }

  private checkCollectibles(): void {
    for (const c of this.collectibles) {
      if (c.collected) continue;
      if (this.overlaps(this.player, c)) {
        c.collected = true;
        this.score += c.value;
        // TODO: play collect SFX
      }
    }
  }

  private checkHazards(): void {
    const p = this.player;
    const tileSize = this.level.tileSize;
    const tiles = this.level.tiles;

    const col = Math.floor((p.x + p.width / 2) / tileSize);
    const row = Math.floor((p.y + p.height - 1) / tileSize);

    if (row >= 0 && row < tiles.length && col >= 0 && col < tiles[0].length) {
      if (tiles[row][col] === TILE.HAZARD) this.hurtPlayer();
      if (tiles[row][col] === TILE.EXIT) this.isComplete = true;
    }
  }

  private hurtPlayer(): void {
    const p = this.player;
    if (p.invincibleFrames > 0) return;

    p.lives--;
    p.invincibleFrames = 120; // 2 seconds at 60fps
    p.vy = PHYSICS.JUMP_FORCE * 0.5; // Bounce up on hurt
    p.vx = p.facingRight ? -200 : 200; // Knock back

    if (p.lives <= 0) {
      p.state = "dead";
      setTimeout(() => { this.isFailed = true; }, 800);
    } else {
      p.state = "hurt";
      setTimeout(() => {
        if (p.state === "hurt") p.state = "idle";
      }, 500);
    }
  }

  /** AABB overlap check */
  private overlaps(
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number }
  ): boolean {
    return a.x < b.x + b.width && a.x + a.width > b.x &&
           a.y < b.y + b.height && a.y + a.height > b.y;
  }

  private updateCamera(): void {
    const canvas = { width: 1080, height: 1920 }; // Will be set from actual canvas
    const worldWidth = this.level.tiles[0].length * this.level.tileSize;
    const worldHeight = this.level.tiles.length * this.level.tileSize;

    // Center camera on player
    this.cameraX = this.player.x - canvas.width / 2 + this.player.width / 2;
    this.cameraY = this.player.y - canvas.height / 2 + this.player.height / 2;

    // Clamp to world bounds
    this.cameraX = Math.max(0, Math.min(this.cameraX, worldWidth - canvas.width));
    this.cameraY = Math.max(0, Math.min(this.cameraY, worldHeight - canvas.height));
  }

  /** Render the full game world */
  render(ctx: CanvasRenderingContext2D, assets: AssetLoader, canvasW: number, canvasH: number): void {
    // Update camera size
    const worldWidth = this.level.tiles[0].length * this.level.tileSize;
    const worldHeight = this.level.tiles.length * this.level.tileSize;
    this.cameraX = Math.max(0, Math.min(
      this.player.x - canvasW / 2, worldWidth - canvasW
    ));
    this.cameraY = Math.max(0, Math.min(
      this.player.y - canvasH / 2, worldHeight - canvasH
    ));

    // Parallax backgrounds
    for (const layer of this.level.parallaxLayers) {
      const img = assets.get(layer.imageKey);
      if (!img) continue;
      const parallaxX = this.cameraX * layer.scrollFactor;
      ctx.drawImage(img, -parallaxX % canvasW, 0, canvasW, canvasH);
      ctx.drawImage(img, canvasW - (parallaxX % canvasW), 0, canvasW, canvasH);
    }

    // Render tiles
    const ts = this.level.tileSize;
    const startCol = Math.floor(this.cameraX / ts);
    const endCol = Math.ceil((this.cameraX + canvasW) / ts);
    const startRow = Math.floor(this.cameraY / ts);
    const endRow = Math.ceil((this.cameraY + canvasH) / ts);

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        if (row < 0 || row >= this.level.tiles.length) continue;
        if (col < 0 || col >= this.level.tiles[0].length) continue;
        const tile = this.level.tiles[row][col];
        if (tile === TILE.AIR) continue;

        const screenX = col * ts - this.cameraX;
        const screenY = row * ts - this.cameraY;

        const tileKey = tile === TILE.PLATFORM ? "platform-tile" :
                        tile === TILE.HAZARD ? "hazard-tile" :
                        tile === TILE.EXIT ? "exit-tile" : "ground-tile-top";
        const img = assets.get(tileKey);
        if (img) ctx.drawImage(img, screenX, screenY, ts, ts);
        else {
          // Fallback solid rect
          ctx.fillStyle = tile === TILE.HAZARD ? "#FF4444" :
                          tile === TILE.PLATFORM ? "#8B5E3C" : "#2D5A27";
          ctx.fillRect(screenX, screenY, ts, ts);
        }
      }
    }

    // Render collectibles
    for (const c of this.collectibles) {
      if (c.collected) continue;
      const screenX = c.x - this.cameraX;
      const screenY = c.y - this.cameraY;
      if (screenX < -ts || screenX > canvasW + ts) continue;
      const img = assets.get("collectible");
      if (img) ctx.drawImage(img, screenX, screenY, c.width, c.height);
      else {
        ctx.fillStyle = "#FFD700";
        ctx.beginPath();
        ctx.arc(screenX + c.width/2, screenY + c.height/2, c.width/2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Render enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const screenX = e.x - this.cameraX;
      const screenY = e.y - this.cameraY;
      if (screenX < -e.width || screenX > canvasW + e.width) continue;

      ctx.save();
      if (!e.facingRight) {
        ctx.translate(screenX + e.width, screenY);
        ctx.scale(-1, 1);
        ctx.drawImage(assets.get("enemy-idle") || new Image(), 0, 0, e.width, e.height);
      } else {
        ctx.drawImage(assets.get("enemy-idle") || new Image(), screenX, screenY, e.width, e.height);
      }
      ctx.restore();
    }

    // Render player
    this.renderPlayer(ctx, assets, canvasW, canvasH);
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, assets: AssetLoader, canvasW: number, canvasH: number): void {
    const p = this.player;
    const screenX = p.x - this.cameraX;
    const screenY = p.y - this.cameraY;

    // Flash when invincible
    if (p.invincibleFrames > 0 && Math.floor(p.invincibleFrames / 4) % 2 === 0) return;

    const frameKey = p.state === "run" ? `player-run-${(p.animFrame % 4) + 1}` :
                     p.state === "jump" ? "player-jump" :
                     p.state === "fall" ? "player-fall" :
                     p.state === "hurt" ? "player-hurt" :
                     p.state === "dead" ? "player-dead" : "player-idle";

    const img = assets.get(frameKey) || assets.get("player-idle");

    ctx.save();
    if (!p.facingRight) {
      ctx.translate(screenX + p.width, screenY);
      ctx.scale(-1, 1);
      if (img) ctx.drawImage(img, 0, 0, p.width, p.height);
    } else {
      if (img) ctx.drawImage(img, screenX, screenY, p.width, p.height);
    }
    ctx.restore();
  }

  // Getters for GameScene
  get levelComplete(): boolean { return this.isComplete; }
  get levelFailed(): boolean { return this.isFailed; }
  get currentScore(): number { return this.score; }
  get currentTimer(): number { return this.timer; }
  get playerLives(): number { return this.player.lives; }
  get collectiblesRemaining(): number {
    return this.collectibles.filter(c => !c.collected).length;
  }
}
```

---

## Step 5: Mobile Controls for Platformer

The existing InputManager only handles tap and swipe — wrong for platformer.
Write `src/engine/PlatformerControls.ts`:

```typescript
/**
 * On-screen virtual controls for mobile platformer.
 * Renders a D-pad (left/right arrows) and a jump button.
 * Designed for thumb-friendly mobile play.
 */
export class PlatformerControls {
  private leftPressed: boolean = false;
  private rightPressed: boolean = false;
  private jumpPressed: boolean = false;
  private jumpJustPressed: boolean = false;
  private prevJumpPressed: boolean = false;

  // Button rectangles in screen coordinates
  private leftBtn:  { x: number; y: number; w: number; h: number };
  private rightBtn: { x: number; y: number; w: number; h: number };
  private jumpBtn:  { x: number; y: number; r: number }; // circle

  constructor(canvasWidth: number, canvasHeight: number, canvas: HTMLCanvasElement) {
    const btnSize = canvasWidth * 0.15;
    const margin  = canvasWidth * 0.05;
    const bottom  = canvasHeight - margin - btnSize;

    this.leftBtn  = { x: margin,             y: bottom, w: btnSize, h: btnSize };
    this.rightBtn = { x: margin + btnSize + margin * 0.5, y: bottom, w: btnSize, h: btnSize };
    this.jumpBtn  = {
      x: canvasWidth - margin - btnSize * 0.75,
      y: bottom + btnSize * 0.25,
      r: btnSize * 0.6
    };

    // Listen for all touches
    canvas.addEventListener("touchstart", this.handleTouchStart.bind(this), { passive: false });
    canvas.addEventListener("touchend",   this.handleTouchEnd.bind(this),   { passive: false });
    canvas.addEventListener("touchmove",  this.handleTouchMove.bind(this),  { passive: false });

    // Keyboard for desktop testing
    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft"  || e.key === "a") this.leftPressed  = true;
      if (e.key === "ArrowRight" || e.key === "d") this.rightPressed = true;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === " ") this.jumpPressed = true;
    });
    window.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft"  || e.key === "a") this.leftPressed  = false;
      if (e.key === "ArrowRight" || e.key === "d") this.rightPressed = false;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === " ") this.jumpPressed = false;
    });
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();
    for (const touch of Array.from(e.changedTouches)) {
      this.updateTouchState(touch.clientX, touch.clientY, true);
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    this.leftPressed = false; this.rightPressed = false; this.jumpPressed = false;
    for (const touch of Array.from(e.changedTouches)) {
      // Re-check remaining active touches
      for (const active of Array.from(e.touches)) {
        this.updateTouchState(active.clientX, active.clientY, true);
      }
    }
  }

  private handleTouchMove(e: TouchEvent): void {
    e.preventDefault();
    this.leftPressed = false; this.rightPressed = false; this.jumpPressed = false;
    for (const touch of Array.from(e.touches)) {
      this.updateTouchState(touch.clientX, touch.clientY, true);
    }
  }

  private updateTouchState(x: number, y: number, pressed: boolean): void {
    if (this.pointInRect(x, y, this.leftBtn))  this.leftPressed  = pressed;
    if (this.pointInRect(x, y, this.rightBtn)) this.rightPressed = pressed;
    if (this.pointInCircle(x, y, this.jumpBtn)) this.jumpPressed = pressed;
  }

  private pointInRect(x: number, y: number, r: {x:number;y:number;w:number;h:number}): boolean {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  private pointInCircle(x: number, y: number, c: {x:number;y:number;r:number}): boolean {
    return Math.hypot(x - c.x, y - c.y) <= c.r;
  }

  /** Call once per frame BEFORE passing input to engine */
  update(): void {
    this.jumpJustPressed = this.jumpPressed && !this.prevJumpPressed;
    this.prevJumpPressed = this.jumpPressed;
  }

  get left():  boolean { return this.leftPressed; }
  get right(): boolean { return this.rightPressed; }
  get jump():  boolean { return this.jumpPressed; }
  get jumpJust(): boolean { return this.jumpJustPressed; }

  /** Render the on-screen buttons */
  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalAlpha = 0.5;

    // Left button
    ctx.fillStyle = this.leftPressed ? "#FFFFFF" : "#888888";
    this.drawRoundRect(ctx, this.leftBtn.x, this.leftBtn.y, this.leftBtn.w, this.leftBtn.h, 12);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${this.leftBtn.h * 0.5}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("◀", this.leftBtn.x + this.leftBtn.w / 2, this.leftBtn.y + this.leftBtn.h / 2);

    // Right button
    ctx.fillStyle = this.rightPressed ? "#FFFFFF" : "#888888";
    this.drawRoundRect(ctx, this.rightBtn.x, this.rightBtn.y, this.rightBtn.w, this.rightBtn.h, 12);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText("▶", this.rightBtn.x + this.rightBtn.w / 2, this.rightBtn.y + this.rightBtn.h / 2);

    // Jump button (circle)
    ctx.beginPath();
    ctx.arc(this.jumpBtn.x, this.jumpBtn.y, this.jumpBtn.r, 0, Math.PI * 2);
    ctx.fillStyle = this.jumpPressed ? "#FFD700" : "#888888";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${this.jumpBtn.r}px Arial`;
    ctx.fillText("▲", this.jumpBtn.x, this.jumpBtn.y);

    ctx.restore();
  }

  private drawRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
}
```

---

## Step 6: Register the Module

After building, update `modules/registry.json`:

```json
"platformer-engine": {
  "status": "ready",
  "path": "modules/platformer-engine/",
  "files": [
    "PlatformerEngine.ts",
    "PlatformerControls.ts",
    "physics.constants.ts",
    "tilemap.types.ts"
  ],
  "description": "Full 2D platformer with physics, tilemap collision, camera, enemies, collectibles, mobile controls",
  "builtInProject": "{project-id}",
  "lastUpdated": "{ISO timestamp}"
}
```

Copy the module files:
```bash
mkdir -p modules/platformer-engine
cp projects/{project-id}/game/src/mechanics/PlatformerEngine.ts modules/platformer-engine/
cp projects/{project-id}/game/src/mechanics/platformer/physics.constants.ts modules/platformer-engine/
cp projects/{project-id}/game/src/engine/PlatformerControls.ts modules/platformer-engine/
cp projects/{project-id}/game/src/data/tilemap.types.ts modules/platformer-engine/
```

---

## Step 7: Update the Asset Checklist for Platformers

The following assets are required in addition to the base UI set.
Tell the asset agent to generate these (they are NOT in 02-asset-pipeline.md's platformer list — that list is incomplete):

```
sprites/
  player-idle.png         256x256
  player-run-1.png        256x256   ← frame 1 of 4
  player-run-2.png        256x256   ← frame 2 of 4
  player-run-3.png        256x256   ← frame 3 of 4
  player-run-4.png        256x256   ← frame 4 of 4
  player-jump.png         256x256   ← ascending
  player-fall.png         256x256   ← descending (different from jump)
  player-hurt.png         256x256
  player-dead.png         256x256
  enemy-idle.png          256x256
  enemy-walk-1.png        256x256
  enemy-walk-2.png        256x256
  collectible.png         128x128

tiles/
  ground-tile-top.png     128x128   ← top face of solid ground
  ground-tile-mid.png     128x128   ← interior solid
  platform-tile.png       192x64    ← one-way platform
  hazard-tile.png         128x128   ← spike or equivalent
  exit-tile.png           128x128   ← level end marker

backgrounds/
  background-layer-1.png  1920x1080 ← far (sky/mountains)
  background-layer-2.png  1920x1080 ← mid (trees/hills)
  background-layer-3.png  1920x1080 ← near (bushes/foreground elements)
```

---

## Step 8: Write Completion Status

Write `modules/platformer-engine/module-complete.json`:

```json
{
  "module": "platformer-engine",
  "status": "ready",
  "builtInProject": "{project-id}",
  "timestamp": "{ISO timestamp}",
  "files": ["PlatformerEngine.ts", "PlatformerControls.ts", "physics.constants.ts", "tilemap.types.ts"],
  "testedIn": "{project-id}",
  "knownLimitations": [
    "Level generation is procedural — not hand-crafted",
    "No moving platforms yet",
    "No wall-jump mechanic",
    "Enemy types limited to patrol and chaser"
  ],
  "futureModules": [
    "Add 03b-platformer-engine-advanced.md for moving platforms + wall jump",
    "Add enemy type 'flying' in a future iteration"
  ]
}
```
