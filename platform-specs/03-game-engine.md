# AGENT SPEC: Game Engine & Code Generator
**Agent Name:** game-engine-agent
**Reads:** `/projects/{project-id}/gdd.json` + `/projects/{project-id}/assets/manifest.json`
**Writes:** `/projects/{project-id}/game/`
**Depends On:** 01 and 02 complete
**Next Agent:** 03 feeds into both 04-qa-testing.md and 07-monetization.md

---

## Your Job

Generate a complete, playable mobile game in TypeScript using the Capacitor framework. The game runs in a browser WebView on iOS and Android. You select the right mechanic template for the genre, wire in all the assets, implement the full game loop, and produce code that compiles without errors.

---

## Step 1: Select the Mechanic Template

Read `gdd.meta.genre` and select the corresponding template:

| Genre | Template | Core Engine |
|---|---|---|
| `match-3` | MatchThreeEngine | Grid-based tile system |
| `puzzle` | PuzzleEngine | State machine + level loader |
| `platformer` | PlatformerEngine | Physics + tilemap |
| `idle` | IdleEngine | Time-based resource loop |
| `runner` | RunnerEngine | Procedural generation + obstacles |
| `arcade` | ArcadeEngine | Score loop + difficulty ramp |
| `word` | WordEngine | Dictionary validation + grid |
| `tower-defense` | TowerDefenseEngine | Pathfinding + wave system |

---

## Step 2: Initialize the Game Project

Create the project structure:

```
/projects/{project-id}/game/
  src/
    main.ts               ← Entry point
    engine/
      GameEngine.ts       ← Core loop (requestAnimationFrame)
      InputManager.ts     ← Touch + mouse unified input
      AssetLoader.ts      ← Loads assets from manifest
      AudioManager.ts     ← Plays music + SFX
      SceneManager.ts     ← Scene/screen transitions
      SaveManager.ts      ← localStorage persistence
    scenes/
      BootScene.ts        ← Asset preloading screen
      MenuScene.ts        ← Main menu
      GameScene.ts        ← Core gameplay
      LevelSelectScene.ts ← Level chooser
      ResultScene.ts      ← Win/lose screen
      SettingsScene.ts    ← Audio/preferences
    mechanics/
      [TemplateEngine].ts ← The genre-specific mechanic file
    ui/
      HUD.ts              ← In-game heads-up display
      Button.ts           ← Reusable button component
      Modal.ts            ← Popup dialogs
      ProgressBar.ts      ← Progress indicator
    data/
      levels.ts           ← Generated level data (see Step 4)
      config.ts           ← Game configuration constants
    types/
      game.types.ts       ← Game-specific TypeScript types
  public/
    assets/               ← Symlink or copy from project assets folder
  index.html              ← Game entry HTML
  capacitor.config.ts     ← Capacitor mobile config
  package.json
  tsconfig.json
  vite.config.ts          ← Vite for bundling
```

---

## Step 3: Implement the Core Engine

Write `src/engine/GameEngine.ts`:

```typescript
/**
 * Core game loop using requestAnimationFrame.
 * All game logic runs through update() and render() at target FPS.
 */
export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private lastTime: number = 0;
  private targetFPS: number; // from gdd.technicalSpec.targetFPS
  private currentScene: Scene | null = null;
  private isRunning: boolean = false;

  constructor(canvas: HTMLCanvasElement, targetFPS: 30 | 60) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.targetFPS = targetFPS;
    this.setupResponsiveCanvas();
  }

  /** Make canvas fill the screen and handle device pixel ratio */
  private setupResponsiveCanvas(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.ctx.scale(dpr, dpr);
    window.addEventListener("resize", () => this.setupResponsiveCanvas());
  }

  /** Load and switch to a new scene */
  async loadScene(scene: Scene): Promise<void> {
    if (this.currentScene) await this.currentScene.destroy();
    this.currentScene = scene;
    await scene.init();
  }

  /** Start the game loop */
  start(): void {
    this.isRunning = true;
    requestAnimationFrame((t) => this.loop(t));
  }

  private loop(timestamp: number): void {
    if (!this.isRunning) return;
    const deltaTime = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;

    if (deltaTime < 1 / this.targetFPS * 1.5) { // Skip if tab was hidden
      this.currentScene?.update(deltaTime);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.currentScene?.render(this.ctx);
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

/** Every scene implements this interface */
export interface Scene {
  init(): Promise<void>;
  update(deltaTime: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  destroy(): Promise<void>;
}
```

Write `src/engine/InputManager.ts` to unify touch and mouse:

```typescript
export class InputManager {
  private touchStart: { x: number; y: number } | null = null;
  private callbacks: Map<string, ((x: number, y: number) => void)[]> = new Map();

  constructor(canvas: HTMLCanvasElement) {
    // Touch events
    canvas.addEventListener("touchstart", (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      this.touchStart = { x: touch.clientX, y: touch.clientY };
      this.emit("tap", touch.clientX, touch.clientY);
    }, { passive: false });

    canvas.addEventListener("touchend", (e) => {
      if (!this.touchStart) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - this.touchStart.x;
      const dy = touch.clientY - this.touchStart.y;
      if (Math.abs(dx) > 30 || Math.abs(dy) > 30) {
        const direction = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? "right" : "left")
          : (dy > 0 ? "down" : "up");
        this.emit(`swipe-${direction}`, touch.clientX, touch.clientY);
      }
      this.touchStart = null;
    });

    // Mouse fallback for desktop testing
    canvas.addEventListener("click", (e) => {
      this.emit("tap", e.clientX, e.clientY);
    });
  }

  on(event: string, callback: (x: number, y: number) => void): void {
    if (!this.callbacks.has(event)) this.callbacks.set(event, []);
    this.callbacks.get(event)!.push(callback);
  }

  private emit(event: string, x: number, y: number): void {
    this.callbacks.get(event)?.forEach((cb) => cb(x, y));
  }
}
```

---

## Step 4: Generate Level Data

Based on `gdd.levels`, generate level data for ALL levels. Write to `src/data/levels.ts`:

For **match-3 / puzzle**: Generate each level as a config object:
```typescript
export const LEVELS: Level[] = Array.from(
  { length: gdd.levels.totalCount },
  (_, i) => generateLevel(i + 1, gdd.levels)
);

function generateLevel(levelNumber: number, config: LevelConfig): Level {
  const difficulty = Math.min(1, levelNumber / (config.totalCount * 0.7));
  return {
    id: levelNumber,
    boardSize: config.levelTemplate.boardSize,
    moveLimit: config.levelTemplate.moveLimit
      ? Math.max(10, 30 - Math.floor(difficulty * 20))
      : null,
    objectives: generateObjectives(levelNumber, difficulty),
    specialTileChance: Math.min(0.3, difficulty * 0.4),
    isUnlocked: levelNumber <= config.tutorialLevels + 1,
  };
}
```

---

## Step 5: Implement the Genre Mechanic

Choose the template from Step 1 and implement it fully. Below is the **Match-3 template** as an example. Implement the equivalent for the actual genre:

```typescript
// src/mechanics/MatchThreeEngine.ts

export class MatchThreeEngine {
  private grid: Tile[][];
  private rows: number;
  private cols: number;
  private selectedTile: { row: number; col: number } | null = null;
  private score: number = 0;
  private moves: number;
  private isAnimating: boolean = false;

  constructor(level: Level) {
    this.rows = level.boardSize!.rows;
    this.cols = level.boardSize!.cols;
    this.moves = level.moveLimit ?? Infinity;
    this.grid = this.initializeGrid();
    // Ensure no matches exist at start
    while (this.findMatches().length > 0) {
      this.grid = this.initializeGrid();
    }
  }

  private initializeGrid(): Tile[][] {
    return Array.from({ length: this.rows }, (_, row) =>
      Array.from({ length: this.cols }, (_, col) => ({
        type: Math.floor(Math.random() * 5) as TileType,
        row, col,
        isSpecial: Math.random() < 0.05,
        state: "idle" as TileState,
      }))
    );
  }

  /** Handle player tap on a tile */
  handleTap(row: number, col: number): void {
    if (this.isAnimating) return;
    if (!this.selectedTile) {
      this.selectedTile = { row, col };
      this.grid[row][col].state = "selected";
      return;
    }
    if (this.isAdjacent(this.selectedTile, { row, col })) {
      this.swapTiles(this.selectedTile, { row, col });
      const matches = this.findMatches();
      if (matches.length > 0) {
        this.moves--;
        this.resolveMatches(matches);
      } else {
        // Swap back — invalid move
        this.swapTiles(this.selectedTile, { row, col });
      }
    }
    this.selectedTile = null;
  }

  /** Find all groups of 3+ matching tiles */
  private findMatches(): Match[] {
    const matches: Match[] = [];
    // Horizontal matches
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols - 2; c++) {
        if (this.grid[r][c].type === this.grid[r][c+1].type &&
            this.grid[r][c].type === this.grid[r][c+2].type) {
          // Extend match as far as it goes
          let end = c + 2;
          while (end + 1 < this.cols && this.grid[r][end+1].type === this.grid[r][c].type) end++;
          matches.push({ tiles: Array.from({length: end-c+1}, (_, i) => ({row: r, col: c+i})) });
        }
      }
    }
    // Vertical matches — same logic, swap row/col
    return matches;
  }

  private resolveMatches(matches: Match[]): void {
    this.isAnimating = true;
    const toRemove = new Set(matches.flatMap(m => m.tiles.map(t => `${t.row},${t.col}`)));
    toRemove.forEach(key => {
      const [r, c] = key.split(",").map(Number);
      this.score += 10;
      this.grid[r][c].state = "removing";
    });
    // After animation: collapse tiles down, fill from top
    setTimeout(() => {
      this.collapseGrid(toRemove);
      this.fillGrid();
      const newMatches = this.findMatches();
      if (newMatches.length > 0) {
        this.resolveMatches(newMatches); // Cascade
      } else {
        this.isAnimating = false;
      }
    }, 300); // Match animation duration
  }

  render(ctx: CanvasRenderingContext2D, assets: AssetLoader): void {
    const cellSize = Math.min(
      ctx.canvas.width / this.cols,
      ctx.canvas.height * 0.7 / this.rows
    );
    const offsetX = (ctx.canvas.width - cellSize * this.cols) / 2;
    const offsetY = ctx.canvas.height * 0.15;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = offsetX + c * cellSize;
        const y = offsetY + r * cellSize;
        const tile = this.grid[r][c];

        // Draw cell background
        ctx.drawImage(assets.get("board-cell-empty"), x, y, cellSize, cellSize);

        // Draw tile
        if (tile.state !== "removing") {
          const img = assets.get(`tile-type-${tile.type + 1}`);
          if (tile.state === "selected") {
            ctx.save();
            ctx.shadowColor = "#FFD700";
            ctx.shadowBlur = 20;
          }
          ctx.drawImage(img, x + 4, y + 4, cellSize - 8, cellSize - 8);
          if (tile.state === "selected") ctx.restore();
        }
      }
    }
  }
}
```

---

## Step 6: Implement All Scenes

Write each scene in `src/scenes/`. Key requirements:

**MenuScene.ts:**
- Show game title from `gdd.meta.title`
- Play `menu-ambient.mp3`
- "Play" button → LevelSelectScene
- "Settings" button → SettingsScene
- Show total stars earned

**LevelSelectScene.ts:**
- Grid of level buttons, locked/unlocked based on save data
- Show star rating (0–3) for completed levels
- Back button → MenuScene

**GameScene.ts:**
- Instantiate the correct mechanic engine
- Render HUD (score, moves, objectives)
- Handle win/lose conditions from GDD
- On win: save progress, show ResultScene
- On lose: show ResultScene with retry option

**ResultScene.ts:**
- Win: show stars earned (based on score thresholds), share button, next level button
- Lose: show score, retry button, menu button
- Play appropriate music (level-complete or level-fail)

**SettingsScene.ts:**
- Music volume toggle
- SFX volume toggle
- Privacy policy link
- Version number

---

## Step 7: Configure Capacitor

Write `capacitor.config.ts`:

```typescript
import { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: process.env.GOOGLE_PLAY_PACKAGE_NAME!,
  appName: process.env.GAME_TITLE!,
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#F7F3E3", // from gdd.artStyle.palette.background
    },
    StatusBar: {
      style: "Dark",
      backgroundColor: "#F7F3E3",
    },
  },
};

export default config;
```

---

## Step 8: Write Package Config

Write `package.json`:

```json
{
  "name": "game-{project-id}",
  "version": "1.0.0",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "cap:add:ios": "npx cap add ios",
    "cap:add:android": "npx cap add android",
    "cap:sync": "npx cap sync",
    "cap:open:ios": "npx cap open ios",
    "cap:open:android": "npx cap open android"
  },
  "dependencies": {
    "@capacitor/core": "^6.0.0",
    "@capacitor/ios": "^6.0.0",
    "@capacitor/android": "^6.0.0",
    "@capacitor/splash-screen": "^6.0.0",
    "@capacitor/status-bar": "^6.0.0"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vite": "^5.0.0"
  }
}
```

---

## Step 9: Verify the Build

Run these commands and confirm they succeed. If they fail, fix the errors before marking complete:

```bash
cd /projects/{project-id}/game
npm install
npm run build
# Should output dist/ folder with no errors
```

---

## Step 10: Write Completion Status

Write `/projects/{project-id}/game-engine-agent-complete.json`:

```json
{
  "agent": "game-engine-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "mechanicTemplate": "<which template was used>",
  "linesOfCode": 0,
  "buildSuccessful": true,
  "nextAgents": ["04-qa-testing.md", "07-monetization.md"]
}
```
