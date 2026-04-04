# MODULE SPEC: Match-3 Engine
**Module Name:** match3-engine
**File:** `modules/match3-engine/`
**Used By:** 03-game-engine.md when `gdd.meta.genre === "match-3"`
**Registry Key:** `match3-engine`

---

## Before You Start

Check `modules/registry.json`.
If `modules.match3-engine.status === "ready"`, copy from `modules/match3-engine/` and skip to Step 6.

---

## What a Match-3 Engine Must Do

- Grid of colored tiles (5–7 types)
- Player swaps adjacent tiles to create matches of 3+
- Matched tiles are removed; tiles above fall down; new tiles fill from top
- Cascades: new matches after falling trigger automatically
- Special tiles: bomb (clears 3x3), rainbow (matches any color)
- Move counter or time limit per level
- Objectives: reach score, collect X of type Y, clear blockers
- Win/lose detection feeding into GameScene
- Works with any tile art from asset pipeline

---

## Step 1: Match-3 Types

Write `src/data/match3.types.ts`:

```typescript
export type TileColor = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = empty

export type TileSpecial = "none" | "bomb" | "rainbow" | "row-clear" | "col-clear";

export interface Tile {
  color: TileColor;
  special: TileSpecial;
  state: "idle" | "selected" | "matched" | "falling" | "new";
  row: number;
  col: number;
  animY: number;         // for fall animation (pixel offset)
  animAlpha: number;     // for fade-in of new tiles
}

export interface Match3Level {
  id: number;
  cols: number;
  rows: number;
  colorCount: number;    // how many tile colors to use (3–6)
  moveLimit: number | null;
  timeLimit: number | null;  // seconds
  objectives: Match3Objective[];
  blockers: Blocker[];       // locked/frozen tiles
  specialTileChance: number; // 0–1, chance of special tiles appearing
}

export interface Match3Objective {
  type: "score" | "collect" | "clear-blocker";
  target: number;
  colorTarget?: TileColor;  // for "collect" type
  current: number;
}

export interface Blocker {
  row: number;
  col: number;
  type: "lock" | "ice";  // lock = requires match adjacent, ice = 2 matches
  hp: number;
}

export interface Match {
  tiles: { row: number; col: number }[];
  special?: TileSpecial;   // what special tile this match creates
}
```

---

## Step 2: Match-3 Level Generator

Write `src/data/match3Levels.ts`:

```typescript
import type { Match3Level } from "./match3.types";

export function generateMatch3Levels(
  totalCount: number,
  difficultyRamp: "gentle" | "medium" | "steep"
): Match3Level[] {
  return Array.from({ length: totalCount }, (_, i) =>
    generateLevel(i + 1, totalCount, difficultyRamp)
  );
}

function generateLevel(
  num: number, total: number,
  ramp: "gentle" | "medium" | "steep"
): Match3Level {
  const d = num / total;
  const m = { gentle: 0.6, medium: 1.0, steep: 1.4 }[ramp];

  return {
    id: num,
    cols: 7,
    rows: 8,
    colorCount: Math.min(6, 3 + Math.floor(d * m * 3)),
    moveLimit: num <= 5 ? null : Math.max(15, Math.floor(40 - d * m * 25)),
    timeLimit: null,
    objectives: [{
      type: "score",
      target: Math.floor(500 + num * 300 + d * m * 2000),
      current: 0,
    }],
    blockers: num >= 10 ? generateBlockers(num, d, m) : [],
    specialTileChance: Math.min(0.25, d * 0.3 * m),
  };
}

function generateBlockers(num: number, d: number, m: number) {
  const count = Math.floor(d * m * 4);
  const positions = [
    { row: 3, col: 3 }, { row: 4, col: 3 }, { row: 3, col: 4 },
    { row: 5, col: 5 }, { row: 2, col: 1 }, { row: 6, col: 2 },
  ];
  return positions.slice(0, count).map(pos => ({
    ...pos,
    type: "lock" as const,
    hp: d > 0.6 ? 2 : 1,
  }));
}
```

---

## Step 3: Match-3 Engine Class

Write `src/mechanics/Match3Engine.ts`:

```typescript
import type {
  Tile, TileColor, TileSpecial, Match, Match3Level, Blocker
} from "../data/match3.types";
import scoringConfig from "../data/scoring-config.json";

const TILE_COLORS = ["transparent","#e74c3c","#3498db","#f39c12","#2ecc71","#9b59b6","#1abc9c"];
const TILE_SIZE = 64;

export class Match3Engine {
  private grid: Tile[][];
  private selected: { row: number; col: number } | null = null;
  private isAnimating: boolean = false;
  private score: number = 0;
  private movesLeft: number;
  private objectives: Match3Level["objectives"];
  private blockers: Map<string, Blocker>;
  private comboCount: number = 0;
  private level: Match3Level;

  constructor(level: Match3Level) {
    this.level = level;
    this.movesLeft = level.moveLimit ?? Infinity;
    this.objectives = level.objectives.map(o => ({ ...o, current: 0 }));
    this.blockers = new Map(level.blockers.map(b => [`${b.row},${b.col}`, { ...b }]));
    this.grid = this.createGrid();
    while (this.findAllMatches().length > 0) {
      this.grid = this.createGrid();
    }
  }

  private createGrid(): Tile[][] {
    return Array.from({ length: this.level.rows }, (_, row) =>
      Array.from({ length: this.level.cols }, (_, col) => ({
        color: (Math.floor(Math.random() * this.level.colorCount) + 1) as TileColor,
        special: Math.random() < this.level.specialTileChance ? this.randomSpecial() : "none",
        state: "idle" as const,
        row, col,
        animY: 0,
        animAlpha: 1,
      }))
    );
  }

  private randomSpecial(): TileSpecial {
    const r = Math.random();
    if (r < 0.5) return "bomb";
    if (r < 0.8) return "row-clear";
    return "rainbow";
  }

  handleTap(row: number, col: number): void {
    if (this.isAnimating || row < 0 || row >= this.level.rows || col < 0 || col >= this.level.cols) return;
    if (this.movesLeft <= 0) return;

    if (!this.selected) {
      this.selected = { row, col };
      this.grid[row][col].state = "selected";
      return;
    }

    const { row: sr, col: sc } = this.selected;
    this.grid[sr][sc].state = "idle";

    if (this.isAdjacent(sr, sc, row, col)) {
      this.swapTiles(sr, sc, row, col);
      const matches = this.findAllMatches();
      if (matches.length > 0) {
        this.movesLeft = Math.max(0, this.movesLeft - 1);
        this.comboCount = 0;
        this.resolveMatches(matches);
      } else {
        this.swapTiles(sr, sc, row, col); // swap back
      }
    }

    this.selected = null;
  }

  private isAdjacent(r1: number, c1: number, r2: number, c2: number): boolean {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  private swapTiles(r1: number, c1: number, r2: number, c2: number): void {
    const tmp = { ...this.grid[r1][c1] };
    this.grid[r1][c1] = { ...this.grid[r2][c2], row: r1, col: c1 };
    this.grid[r2][c2] = { ...tmp, row: r2, col: c2 };
  }

  private findAllMatches(): Match[] {
    const matches: Match[] = [];
    const matched = new Set<string>();

    // Horizontal
    for (let r = 0; r < this.level.rows; r++) {
      for (let c = 0; c < this.level.cols - 2; c++) {
        const color = this.grid[r][c].color;
        if (!color) continue;
        if (this.grid[r][c + 1].color === color && this.grid[r][c + 2].color === color) {
          let end = c + 2;
          while (end + 1 < this.level.cols && this.grid[r][end + 1].color === color) end++;
          const tiles = Array.from({ length: end - c + 1 }, (_, i) => ({ row: r, col: c + i }));
          if (!tiles.some(t => matched.has(`${t.row},${t.col}`))) {
            tiles.forEach(t => matched.add(`${t.row},${t.col}`));
            matches.push({ tiles, special: tiles.length >= 5 ? "rainbow" : tiles.length >= 4 ? "bomb" : "none" });
          }
        }
      }
    }

    // Vertical
    for (let c = 0; c < this.level.cols; c++) {
      for (let r = 0; r < this.level.rows - 2; r++) {
        const color = this.grid[r][c].color;
        if (!color) continue;
        if (this.grid[r + 1][c].color === color && this.grid[r + 2][c].color === color) {
          let end = r + 2;
          while (end + 1 < this.level.rows && this.grid[end + 1][c].color === color) end++;
          const tiles = Array.from({ length: end - r + 1 }, (_, i) => ({ row: r + i, col: c }));
          if (!tiles.some(t => matched.has(`${t.row},${t.col}`))) {
            tiles.forEach(t => matched.add(`${t.row},${t.col}`));
            matches.push({ tiles, special: tiles.length >= 5 ? "rainbow" : tiles.length >= 4 ? "row-clear" : "none" });
          }
        }
      }
    }

    return matches;
  }

  private resolveMatches(matches: Match[]): void {
    this.isAnimating = true;
    this.comboCount++;

    const multiplier = scoringConfig.comboEnabled && this.comboCount >= scoringConfig.comboThreshold
      ? scoringConfig.comboMultiplier : 1;

    // Mark matched tiles and score
    const toRemove = new Set<string>();
    for (const match of matches) {
      for (const t of match.tiles) {
        const key = `${t.row},${t.col}`;
        if (toRemove.has(key)) continue;
        toRemove.add(key);
        this.score += 10 * multiplier;
        this.updateObjective(this.grid[t.row][t.col].color);
        this.grid[t.row][t.col].state = "matched";

        // Handle blocker adjacent
        this.damageAdjacentBlockers(t.row, t.col);
      }
      // Create special tile if match warrants it
      if (match.special && match.special !== "none" && match.tiles.length > 0) {
        const center = match.tiles[Math.floor(match.tiles.length / 2)];
        this.grid[center.row][center.col].special = match.special;
        this.grid[center.row][center.col].state = "idle";
        toRemove.delete(`${center.row},${center.col}`);
      }
    }

    setTimeout(() => {
      // Remove matched tiles
      for (const key of toRemove) {
        const [r, c] = key.split(",").map(Number);
        this.grid[r][c].color = 0;
        this.grid[r][c].state = "idle";
        this.grid[r][c].special = "none";
      }

      // Gravity — tiles fall down
      this.applyGravity();

      // Check for cascade
      setTimeout(() => {
        const newMatches = this.findAllMatches();
        if (newMatches.length > 0) {
          this.resolveMatches(newMatches);
        } else {
          this.comboCount = 0;
          this.isAnimating = false;
        }
      }, 350);
    }, 400);
  }

  private applyGravity(): void {
    for (let c = 0; c < this.level.cols; c++) {
      let emptyRow = this.level.rows - 1;
      for (let r = this.level.rows - 1; r >= 0; r--) {
        if (this.grid[r][c].color !== 0) {
          if (r !== emptyRow) {
            this.grid[emptyRow][c] = { ...this.grid[r][c], row: emptyRow, state: "falling" };
            this.grid[r][c] = { color: 0, special: "none", state: "idle", row: r, col: c, animY: 0, animAlpha: 1 };
          }
          emptyRow--;
        }
      }
      // Fill empty spaces from top
      for (let r = emptyRow; r >= 0; r--) {
        this.grid[r][c] = {
          color: (Math.floor(Math.random() * this.level.colorCount) + 1) as TileColor,
          special: "none",
          state: "new",
          row: r, col: c,
          animY: -((emptyRow - r + 1) * TILE_SIZE),
          animAlpha: 0,
        };
      }
    }
  }

  private updateObjective(color: TileColor): void {
    for (const obj of this.objectives) {
      if (obj.type === "score") obj.current = this.score;
      else if (obj.type === "collect" && obj.colorTarget === color) obj.current++;
    }
  }

  private damageAdjacentBlockers(row: number, col: number): void {
    const adjacent = [[row-1,col],[row+1,col],[row,col-1],[row,col+1]];
    for (const [r, c] of adjacent) {
      const key = `${r},${c}`;
      const blocker = this.blockers.get(key);
      if (blocker) {
        blocker.hp--;
        if (blocker.hp <= 0) {
          this.blockers.delete(key);
          if (this.grid[r][c]) {
            this.grid[r][c].color = (Math.floor(Math.random() * this.level.colorCount) + 1) as TileColor;
          }
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, assets: Map<string, HTMLImageElement>): void {
    const offsetX = (540 - this.level.cols * TILE_SIZE) / 2;
    const offsetY = 120;

    for (let r = 0; r < this.level.rows; r++) {
      for (let c = 0; c < this.level.cols; c++) {
        const tile = this.grid[r][c];
        const x = offsetX + c * TILE_SIZE;
        const y = offsetY + r * TILE_SIZE + tile.animY;

        // Cell background
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

        if (!tile.color) continue;

        // Check blocker
        const isBlocked = this.blockers.has(`${r},${c}`);

        // Draw tile
        const tileKey = `tile-type-${tile.color}`;
        const img = assets.get(tileKey);
        ctx.globalAlpha = tile.animAlpha;
        if (img) {
          ctx.drawImage(img, x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        } else {
          ctx.fillStyle = TILE_COLORS[tile.color];
          ctx.beginPath();
          ctx.roundRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8, 8);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Selection glow
        if (tile.state === "selected") {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }

        // Special tile indicator
        if (tile.special !== "none") {
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.font = "16px Arial";
          ctx.textAlign = "center";
          ctx.fillText(
            tile.special === "bomb" ? "💣" : tile.special === "rainbow" ? "🌈" : "⚡",
            x + TILE_SIZE / 2, y + TILE_SIZE - 8
          );
        }

        // Blocker overlay
        if (isBlocked) {
          ctx.fillStyle = "rgba(100,100,120,0.6)";
          ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          ctx.fillStyle = "white";
          ctx.font = "16px Arial";
          ctx.textAlign = "center";
          ctx.fillText("🔒", x + TILE_SIZE / 2, y + TILE_SIZE / 2 + 6);
        }
      }
    }
  }

  handleTilePosition(screenX: number, screenY: number): { row: number; col: number } {
    const offsetX = (540 - this.level.cols * TILE_SIZE) / 2;
    const offsetY = 120;
    return {
      col: Math.floor((screenX - offsetX) / TILE_SIZE),
      row: Math.floor((screenY - offsetY) / TILE_SIZE),
    };
  }

  get currentScore(): number { return this.score; }
  get movesRemaining(): number { return this.movesLeft; }
  get isLevelComplete(): boolean {
    return this.objectives.every(o => o.current >= o.target);
  }
  get isLevelFailed(): boolean {
    return this.movesLeft <= 0 && !this.isLevelComplete;
  }
  get objectiveProgress(): Match3Level["objectives"] { return this.objectives; }
}
```

---

## Step 4: Register and Copy Module

Update `modules/registry.json` and copy files:
```bash
mkdir -p modules/match3-engine
cp projects/{project-id}/game/src/mechanics/Match3Engine.ts modules/match3-engine/
cp projects/{project-id}/game/src/data/match3.types.ts modules/match3-engine/
cp projects/{project-id}/game/src/data/match3Levels.ts modules/match3-engine/
```

Write `modules/match3-engine/module-complete.json`:
```json
{
  "module": "match3-engine",
  "status": "ready",
  "timestamp": "{ISO timestamp}",
  "knownLimitations": [
    "Special tile activation (bombs etc) not fully implemented — they appear but don't trigger",
    "No timed mode yet — only move-limited",
    "No shuffle detection (stuck boards)"
  ]
}
```
