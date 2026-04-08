# AGENT SPEC: Additional Genre Engines
**Agent Name:** genre-engines-agent
**Module Names:** topdown-engine, puzzle-engine, card-engine, trivia-engine
**Reads:** 03-game-engine.md + `gdd.json`
**Writes:** Four new genre engine modules registered in modules/registry.json
**Depends On:** 03-game-engine.md complete
**Check First:** `modules/registry.json` — if any module status is "ready", copy it instead of building

---

## Before You Start

Check `modules/registry.json` for each engine below.
Status "ready" means copy from `modules/` — do not rebuild.
Only build engines your specific game's GDD requires.

---

## Engine A: Top-Down (Adventure / RPG Overworld)

**When to use:** `gdd.meta.genre === "top-down"` or `"adventure"` or `"rpg"`
**Examples:** Zelda-style exploration, top-down shooters, stealth games, farming sims

Write `projects/{project-id}/game/src/mechanics/TopDownEngine.ts`:

```typescript
/**
 * Top-down engine with 4-directional or 8-directional movement.
 * Handles tile-based collision on a top-down map.
 * Player can face 4 directions — spritesheet must have 4 direction rows.
 *
 * Coordinate system: logical 540×960, tiles are 48×48.
 * Camera follows player with smooth lerp.
 * Interaction radius: 64px — entities within range show "!" indicator.
 */
export class TopDownEngine {
  private playerX: number;
  private playerY: number;
  private playerVX: number = 0;
  private playerVY: number = 0;
  private facing: "up" | "down" | "left" | "right" = "down";
  private isMoving: boolean = false;
  private cameraX: number = 0;
  private cameraY: number = 0;
  private interactables: Interactable[] = [];
  private nearbyInteractable: Interactable | null = null;

  // Config from GDD
  private moveSpeed: number;         // px/s
  private mapTiles: number[][];
  private tileSize: number = 48;
  private solidTiles: Set<number>;   // tile IDs that block movement

  constructor(level: TopDownLevel, gdd: any) {
    this.playerX = level.playerStart.x;
    this.playerY = level.playerStart.y;
    this.moveSpeed = gdd.technicalSpec?.moveSpeed ?? 160;
    this.mapTiles = level.tiles;
    this.solidTiles = new Set(level.solidTileIds ?? [1, 2, 3]);
    this.interactables = level.interactables ?? [];
  }

  update(dt: number, input: TopDownInput): void {
    // Movement
    this.playerVX = input.moveX * this.moveSpeed;
    this.playerVY = input.moveY * this.moveSpeed;
    this.isMoving = Math.abs(this.playerVX) + Math.abs(this.playerVY) > 0;

    // Facing direction
    if (Math.abs(input.moveX) > Math.abs(input.moveY)) {
      this.facing = input.moveX > 0 ? "right" : "left";
    } else if (Math.abs(input.moveY) > 0) {
      this.facing = input.moveY > 0 ? "down" : "up";
    }

    // Move with collision
    const newX = this.playerX + this.playerVX * dt;
    const newY = this.playerY + this.playerVY * dt;

    if (!this.isSolid(newX, this.playerY)) this.playerX = newX;
    if (!this.isSolid(this.playerX, newY)) this.playerY = newY;

    // Smooth camera follow
    const targetCX = this.playerX - 270;  // 270 = half logical width
    const targetCY = this.playerY - 480;  // 480 = half logical height
    this.cameraX += (targetCX - this.cameraX) * 8 * dt;
    this.cameraY += (targetCY - this.cameraY) * 8 * dt;

    // Clamp camera to map bounds
    const mapW = this.mapTiles[0].length * this.tileSize;
    const mapH = this.mapTiles.length * this.tileSize;
    this.cameraX = Math.max(0, Math.min(mapW - 540, this.cameraX));
    this.cameraY = Math.max(0, Math.min(mapH - 960, this.cameraY));

    // Find nearby interactable
    this.nearbyInteractable = this.interactables.find(i => {
      const dx = i.x - this.playerX;
      const dy = i.y - this.playerY;
      return Math.sqrt(dx*dx + dy*dy) < 64;
    }) ?? null;

    // Interact
    if (input.interactPressed && this.nearbyInteractable) {
      this.nearbyInteractable.onInteract();
    }
  }

  private isSolid(x: number, y: number): boolean {
    // Check 4 corners of player hitbox (32×32 centered)
    const points = [
      [x - 12, y - 12], [x + 12, y - 12],
      [x - 12, y + 12], [x + 12, y + 12],
    ];
    return points.some(([px, py]) => {
      const col = Math.floor(px / this.tileSize);
      const row = Math.floor(py / this.tileSize);
      if (row < 0 || row >= this.mapTiles.length) return true;
      if (col < 0 || col >= this.mapTiles[0].length) return true;
      return this.solidTiles.has(this.mapTiles[row][col]);
    });
  }

  render(ctx: CanvasRenderingContext2D, assets: Map<string, HTMLImageElement>): void {
    ctx.save();
    ctx.translate(-this.cameraX, -this.cameraY);

    // Tiles
    const startCol = Math.floor(this.cameraX / this.tileSize);
    const startRow = Math.floor(this.cameraY / this.tileSize);
    const endCol = startCol + Math.ceil(540 / this.tileSize) + 1;
    const endRow = startRow + Math.ceil(960 / this.tileSize) + 1;

    for (let r = startRow; r < Math.min(endRow, this.mapTiles.length); r++) {
      for (let c = startCol; c < Math.min(endCol, this.mapTiles[0].length); c++) {
        const tileId = this.mapTiles[r][c];
        if (!tileId) continue;
        const img = assets.get(`tile-${tileId}`);
        const x = c * this.tileSize, y = r * this.tileSize;
        if (img) ctx.drawImage(img, x, y, this.tileSize, this.tileSize);
        else {
          ctx.fillStyle = ["","#4a6340","#8B5E3C","#2a3a5c"][tileId] ?? "#888";
          ctx.fillRect(x, y, this.tileSize, this.tileSize);
        }
      }
    }

    // Interactables
    for (const i of this.interactables) {
      const img = assets.get(i.spriteKey);
      if (img) ctx.drawImage(img, i.x - 24, i.y - 24, 48, 48);
      if (i === this.nearbyInteractable) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 18px Arial";
        ctx.textAlign = "center";
        ctx.fillText("!", i.x, i.y - 32);
      }
    }

    // Player (directional sprite)
    const dirRow = { down: 0, left: 1, right: 2, up: 3 }[this.facing];
    const frameKey = this.isMoving
      ? `player-walk-${this.facing}`
      : `player-idle-${this.facing}`;
    const playerImg = assets.get(frameKey) ?? assets.get("player-idle-down");
    if (playerImg) ctx.drawImage(playerImg, this.playerX - 24, this.playerY - 24, 48, 48);

    ctx.restore();
  }

  get playerPosition(): { x: number; y: number } {
    return { x: this.playerX, y: this.playerY };
  }
}

interface TopDownLevel {
  tiles: number[][];
  solidTileIds?: number[];
  playerStart: { x: number; y: number };
  interactables: Interactable[];
}

interface Interactable {
  x: number; y: number;
  spriteKey: string;
  onInteract: () => void;
}

interface TopDownInput {
  moveX: number;
  moveY: number;
  interactPressed: boolean;
}
```

**Register after building:**
```bash
cp projects/{id}/game/src/mechanics/TopDownEngine.ts modules/topdown-engine/
```
Update `modules/registry.json`: `"topdown-engine": { "status": "ready", ... }`

---

## Engine B: Sliding Puzzle / Sokoban

**When to use:** `gdd.meta.genre === "puzzle"` and GDD describes moving blocks or tiles
**Examples:** 15-puzzle, Sokoban (push boxes to targets), ice sliding puzzles

Write `projects/{project-id}/game/src/mechanics/PuzzleEngine.ts`:

```typescript
/**
 * Grid-based puzzle engine.
 * Supports: 15-tile sliding puzzles, Sokoban box-pushing, ice sliding.
 * All built on the same grid state machine — configured by GDD.
 */
export type PuzzleType = "sliding" | "sokoban" | "ice-push";

export interface PuzzleCell {
  type: "empty" | "wall" | "floor" | "target" | "box" | "box-on-target" | "player";
  x: number;
  y: number;
}

export class PuzzleEngine {
  private grid: PuzzleCell[][];
  private playerX: number;
  private playerY: number;
  private moveHistory: Array<{ playerX: number; playerY: number; grid: PuzzleCell[][] }> = [];
  private cols: number;
  private rows: number;
  private type: PuzzleType;
  private moveCount: number = 0;

  constructor(level: PuzzleLevel) {
    this.cols = level.grid[0].length;
    this.rows = level.grid.length;
    this.type = level.type;
    this.grid = level.grid.map(row => row.map(cell => ({ ...cell })));

    // Find player start
    const playerCell = this.grid.flat().find(c => c.type === "player");
    this.playerX = playerCell?.x ?? 0;
    this.playerY = playerCell?.y ?? 0;
  }

  move(dx: number, dy: number): boolean {
    const nx = this.playerX + dx;
    const ny = this.playerY + dy;

    if (nx < 0 || nx >= this.cols || ny < 0 || ny >= this.rows) return false;
    const target = this.grid[ny][nx];
    if (target.type === "wall") return false;

    // Save state for undo
    this.saveHistory();

    if (this.type === "sokoban" && (target.type === "box" || target.type === "box-on-target")) {
      // Try to push the box
      const bx = nx + dx, by = ny + dy;
      if (bx < 0 || bx >= this.cols || by < 0 || by >= this.rows) return false;
      const boxTarget = this.grid[by][bx];
      if (boxTarget.type === "wall" || boxTarget.type === "box" || boxTarget.type === "box-on-target") return false;

      // Move box
      this.grid[ny][nx].type = this.grid[ny][nx].type === "box-on-target" ? "target" : "floor";
      this.grid[by][bx].type = boxTarget.type === "target" ? "box-on-target" : "box";
    }

    // Move player
    this.grid[this.playerY][this.playerX].type = "floor";
    this.grid[ny][nx].type = "player";
    this.playerX = nx;
    this.playerY = ny;
    this.moveCount++;
    return true;
  }

  undo(): void {
    const prev = this.moveHistory.pop();
    if (!prev) return;
    this.playerX = prev.playerX;
    this.playerY = prev.playerY;
    this.grid = prev.grid.map(row => row.map(c => ({ ...c })));
  }

  get isSolved(): boolean {
    if (this.type === "sokoban") {
      return this.grid.flat().every(c => c.type !== "box");
    }
    if (this.type === "sliding") {
      return this.grid.flat().every((c, i) => {
        const expectedId = i + 1;
        return c.x === (expectedId - 1) % this.cols && c.y === Math.floor((expectedId - 1) / this.cols);
      });
    }
    return false;
  }

  private saveHistory(): void {
    if (this.moveHistory.length > 50) this.moveHistory.shift();
    this.moveHistory.push({
      playerX: this.playerX,
      playerY: this.playerY,
      grid: this.grid.map(row => row.map(c => ({ ...c }))),
    });
  }

  get moves(): number { return this.moveCount; }
}

interface PuzzleLevel {
  type: PuzzleType;
  grid: PuzzleCell[][];
  parMoves?: number;
}
```

---

## Engine C: Card / Deck-Building

**When to use:** `gdd.meta.genre === "card"` or `"deck-builder"`
**Examples:** Solitaire variants, memory card match, simple turn-based card battles

Write `projects/{project-id}/game/src/mechanics/CardEngine.ts`:

```typescript
/**
 * Card engine supporting: Memory match, Solitaire, simple card battle.
 * Configured by gdd.meta.cardGameType.
 */
export type CardGameType = "memory" | "solitaire" | "battle";

export interface Card {
  id: string;
  faceKey: string;       // Asset key for card face
  value: number;         // Numeric value (suit/rank for solitaire, power for battle)
  suit?: string;
  isFaceUp: boolean;
  isMatched: boolean;
  x: number;
  y: number;
  targetX: number;       // Animated target position
  targetY: number;
}

export class CardEngine {
  private deck: Card[] = [];
  private selectedCards: Card[] = [];
  private matchCount: number = 0;
  private moveCount: number = 0;
  private type: CardGameType;
  private isAnimating: boolean = false;

  constructor(type: CardGameType, pairCount: number = 8) {
    this.type = type;
    this.deck = this.buildDeck(type, pairCount);
    this.shuffle();
    this.layoutCards();
  }

  private buildDeck(type: CardGameType, pairCount: number): Card[] {
    if (type === "memory") {
      const cards: Card[] = [];
      for (let i = 0; i < pairCount; i++) {
        for (let j = 0; j < 2; j++) {
          cards.push({
            id: `${i}-${j}`,
            faceKey: `card-face-${i}`,
            value: i,
            isFaceUp: false,
            isMatched: false,
            x: 0, y: 0, targetX: 0, targetY: 0,
          });
        }
      }
      return cards;
    }
    // Extend for solitaire / battle as needed
    return [];
  }

  private shuffle(): void {
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
  }

  private layoutCards(): void {
    if (this.type === "memory") {
      const cols = 4, cardW = 110, cardH = 140;
      const startX = (540 - cols * cardW) / 2 + cardW / 2;
      const startY = 160;
      this.deck.forEach((card, i) => {
        card.x = card.targetX = startX + (i % cols) * cardW;
        card.y = card.targetY = startY + Math.floor(i / cols) * (cardH + 16);
      });
    }
  }

  handleTap(x: number, y: number): void {
    if (this.isAnimating) return;
    const CARD_W = 100, CARD_H = 130;
    const tapped = this.deck.find(c =>
      !c.isFaceUp && !c.isMatched &&
      Math.abs(c.x - x) < CARD_W / 2 &&
      Math.abs(c.y - y) < CARD_H / 2
    );
    if (!tapped) return;

    tapped.isFaceUp = true;
    this.selectedCards.push(tapped);

    if (this.selectedCards.length === 2) {
      this.moveCount++;
      if (this.selectedCards[0].value === this.selectedCards[1].value) {
        // Match
        this.selectedCards.forEach(c => c.isMatched = true);
        this.matchCount++;
        this.selectedCards = [];
      } else {
        // No match — flip back after delay
        this.isAnimating = true;
        setTimeout(() => {
          this.selectedCards.forEach(c => c.isFaceUp = false);
          this.selectedCards = [];
          this.isAnimating = false;
        }, 1000);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, assets: Map<string, HTMLImageElement>): void {
    const W = 100, H = 130;
    for (const card of this.deck) {
      const x = card.x - W / 2, y = card.y - H / 2;
      if (card.isMatched) {
        ctx.globalAlpha = 0.3;
      }
      if (card.isFaceUp) {
        const img = assets.get(card.faceKey);
        if (img) ctx.drawImage(img, x, y, W, H);
        else {
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.roundRect(x, y, W, H, 8);
          ctx.fill();
          ctx.fillStyle = "#333";
          ctx.font = "bold 28px Arial";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(card.value + 1), card.x, card.y);
        }
      } else {
        const back = assets.get("card-back");
        if (back) ctx.drawImage(back, x, y, W, H);
        else {
          ctx.fillStyle = "#2563eb";
          ctx.beginPath();
          ctx.roundRect(x, y, W, H, 8);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  get isComplete(): boolean { return this.matchCount === this.deck.length / 2; }
  get moves(): number { return this.moveCount; }
}
```

---

## Engine D: Trivia / Quiz

**When to use:** `gdd.meta.genre === "trivia"` or `"quiz"`
**Examples:** Multiple choice quiz, timed trivia, educational games

Write `projects/{project-id}/game/src/mechanics/TriviaEngine.ts`:

```typescript
export interface TriviaQuestion {
  id: string;
  question: string;
  answers: string[];       // 4 options
  correctIndex: number;    // 0-3
  category?: string;
  difficulty?: "easy" | "medium" | "hard";
  explanation?: string;    // Shown after answering
}

export class TriviaEngine {
  private questions: TriviaQuestion[];
  private currentIndex: number = 0;
  private selectedAnswer: number | null = null;
  private isAnswered: boolean = false;
  private score: number = 0;
  private streak: number = 0;
  private timeLimit: number;         // seconds per question
  private timeRemaining: number;
  private isTimerActive: boolean = false;

  constructor(questions: TriviaQuestion[], timeLimit: number = 20) {
    this.questions = this.shuffle([...questions]);
    this.timeLimit = timeLimit;
    this.timeRemaining = timeLimit;
  }

  startTimer(): void { this.isTimerActive = true; }

  update(dt: number): void {
    if (!this.isTimerActive || this.isAnswered) return;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining === 0) {
      this.timeOut();
    }
  }

  selectAnswer(index: number): void {
    if (this.isAnswered) return;
    this.selectedAnswer = index;
    this.isAnswered = true;
    this.isTimerActive = false;

    const isCorrect = index === this.current.correctIndex;
    if (isCorrect) {
      this.streak++;
      // Bonus for speed: more points if answered quickly
      const speedBonus = Math.floor((this.timeRemaining / this.timeLimit) * 50);
      this.score += 100 + speedBonus + (this.streak > 2 ? this.streak * 10 : 0);
    } else {
      this.streak = 0;
    }
  }

  private timeOut(): void {
    this.isAnswered = true;
    this.streak = 0;
  }

  nextQuestion(): void {
    if (this.currentIndex < this.questions.length - 1) {
      this.currentIndex++;
      this.selectedAnswer = null;
      this.isAnswered = false;
      this.timeRemaining = this.timeLimit;
      this.isTimerActive = true;
    }
  }

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  get current(): TriviaQuestion { return this.questions[this.currentIndex]; }
  get progress(): number { return (this.currentIndex + 1) / this.questions.length; }
  get isCorrect(): boolean { return this.selectedAnswer === this.current.correctIndex; }
  get isComplete(): boolean { return this.currentIndex >= this.questions.length - 1 && this.isAnswered; }
  get currentScore(): number { return this.score; }
  get currentStreak(): number { return this.streak; }
  get timerPercent(): number { return this.timeRemaining / this.timeLimit; }
}
```

**GDD generator addition** — when genre is "trivia", spec 01 should generate questions using Claude:
```typescript
// In game-design agent, after building GDD:
if (gdd.meta.genre === "trivia") {
  const questionsResponse = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 3000,
    messages: [{
      role: "user",
      content: `Generate 30 trivia questions for a ${gdd.meta.theme} trivia game.
      Mix of easy (10), medium (14), hard (6).
      Return JSON array: [{id, question, answers: [4 options], correctIndex, difficulty, explanation}]`
    }]
  });
  gdd.triviaQuestions = JSON.parse(/* extract from response */);
}
```

---

## Completion Status

Write `genre-engines-agent-complete.json`:
```json
{
  "agent": "genre-engines-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "enginesBuilt": ["TopDownEngine", "PuzzleEngine", "CardEngine", "TriviaEngine"],
  "registeredInModuleRegistry": true,
  "gddGenreValues": {
    "topdown": ["top-down", "adventure", "rpg"],
    "puzzle": ["puzzle", "sokoban", "sliding"],
    "card": ["card", "deck-builder", "memory"],
    "trivia": ["trivia", "quiz", "educational"]
  }
}
```
