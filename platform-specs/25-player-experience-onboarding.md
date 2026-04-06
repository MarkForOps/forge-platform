# AGENT SPEC: Player Experience — First Session & Onboarding
**Agent Name:** player-experience-onboarding-agent
**Reads:** `gdd.json` + `character-manifest.json` + existing game source
**Writes:** Cold open scene, tutorial level design, character personality layer
**Depends On:** 03-game-engine.md + genre engine complete
**Critical:** This replaces the generic menu-first flow. Apply before any user testing.

---

## The Problem This Solves

Most games from no-code platforms open like this:
1. Logo screen
2. Main menu
3. Player taps Play
4. Level 1 starts with a text popup: "Tap to jump!"

This feels like a prototype. Players make their keep-or-delete decision
in the first 60 seconds. This spec replaces that flow with a
professional cold open and environmental tutorial.

---

## Step 1: Cold Open Scene

The cold open plays ONCE — on first launch only. It skips the menu entirely
and places the player directly into the world. No tutorial text.
The world teaches through design.

Write `projects/{project-id}/game/src/scenes/ColdOpenScene.ts`:

```typescript
import type { Scene } from "../engine/GameEngine";
import type { ContentLoader } from "../engine/ContentLoader";

/**
 * Cold open — plays on first launch only.
 * Replaces the menu as the entry point.
 *
 * Flow:
 * 1. World fades in (no UI — just the game world)
 * 2. Character appears, plays idle animation
 * 3. A story beat happens (genre-specific — see below)
 * 4. First input prompt appears organically
 * 5. Tutorial level begins
 *
 * Never shown again after first completion.
 * Skip button appears after 3 seconds for returning players who somehow see it.
 */
export class ColdOpenScene implements Scene {
  private phase: ColdOpenPhase = "fade-in";
  private phaseTimer: number = 0;
  private hasShownSkip: boolean = false;
  private loader: ContentLoader;
  private assets: Map<string, HTMLImageElement>;
  private strings: ReturnType<ContentLoader["getString"]> extends string ? Record<string, string> : never;

  // World scroll for parallax effect during open
  private worldX: number = 200;  // Start mid-world
  private cameraEase: number = 0;

  constructor(loader: ContentLoader, assets: Map<string, HTMLImageElement>) {
    this.loader = loader;
    this.assets = assets;
  }

  async init(): Promise<void> {
    // Mark cold open as seen so it doesn't replay
    localStorage.setItem("forge_cold_open_seen", "1");
  }

  update(deltaTime: number): void {
    this.phaseTimer += deltaTime;

    switch (this.phase) {
      case "fade-in":
        if (this.phaseTimer > 1.5) this.transition("world-reveal");
        break;

      case "world-reveal":
        // Slow pan — world drifts gently right to left
        this.worldX = Math.max(0, this.worldX - 30 * deltaTime);
        if (this.phaseTimer > 2.0) this.transition("story-beat");
        break;

      case "story-beat":
        // Genre-specific story beat — see Step 2
        if (this.phaseTimer > 3.0) this.transition("input-prompt");
        break;

      case "input-prompt":
        // Prompt appears — waiting for player input
        if (this.phaseTimer > 8.0) {
          // Auto-advance if player doesn't tap (passive player)
          this.endColdOpen();
        }
        break;
    }

    // Show skip button after 3 seconds total
    if (!this.hasShownSkip && this.phaseTimer > 3.0) {
      this.hasShownSkip = true;
    }
  }

  handleTap(x: number, y: number): void {
    if (this.phase === "input-prompt") {
      this.endColdOpen();
    }
    // Skip button tap
    if (this.hasShownSkip && y > 880) {
      this.endColdOpen();
    }
  }

  private transition(next: ColdOpenPhase): void {
    this.phase = next;
    this.phaseTimer = 0;
  }

  private endColdOpen(): void {
    // Go to tutorial level (level 1) — not the menu
    import("./GameScene").then(({ GameScene }) => {
      import("../engine/SceneManager").then(({ SceneManager }) => {
        SceneManager.load(new GameScene(this.loader.levels[0], this.loader, this.assets));
      });
    });
  }

  render(ctx: CanvasRenderingContext2D): void {
    const W = 540, H = 960;

    // Draw the game world (same renderer as GameScene but no HUD, no controls)
    this.renderWorldBackground(ctx, W, H);
    this.renderWorldTiles(ctx, W, H);
    this.renderCharacter(ctx, W, H);

    // Phase overlays
    if (this.phase === "fade-in") {
      const alpha = Math.max(0, 1 - this.phaseTimer / 1.5);
      ctx.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (this.phase === "story-beat") {
      this.renderStoryBeat(ctx, W, H);
    }

    if (this.phase === "input-prompt") {
      this.renderInputPrompt(ctx, W, H);
    }

    // Skip button (subtle)
    if (this.hasShownSkip && this.phase !== "fade-in") {
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.font = "13px Arial";
      ctx.textAlign = "right";
      ctx.fillText("Skip →", W - 24, H - 24);
    }
  }

  /**
   * The story beat is genre-specific.
   * For a platformer: something startles the character (an owl swoops past).
   * For a runner: the character gets a running start, then obstacles appear.
   * For match-3: puzzle pieces fall and one glows invitingly.
   * For idle: a tiny resource appears and sparkles.
   *
   * This is rendered as a simple animated sequence using existing assets.
   */
  private renderStoryBeat(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Owl enemy sweeps across screen from right (for platformer)
    const owlImg = this.assets.get("enemy-idle");
    if (owlImg) {
      const swoopX = W + 100 - this.phaseTimer * 300; // Moves left
      const swoopY = H * 0.35 + Math.sin(this.phaseTimer * 4) * 30;
      ctx.save();
      ctx.scale(-1, 1);  // Flip to face left
      ctx.drawImage(owlImg, -swoopX - 60, swoopY, 60, 60);
      ctx.restore();
    }

    // Character "startled" — slightly bounce back
    // (handled in renderCharacter based on phase)
  }

  private renderInputPrompt(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Pulsing tap indicator over the character
    const pulse = 0.7 + 0.3 * Math.sin(this.phaseTimer * 3);
    const playerY = H * 0.72;

    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 18px Arial";
    ctx.textAlign = "center";
    ctx.fillText("TAP TO START", W / 2, playerY - 80);

    // Animated chevron
    const chevronY = playerY - 55 + Math.sin(this.phaseTimer * 3) * 5;
    ctx.font = "24px Arial";
    ctx.fillText("▼", W / 2, chevronY);

    ctx.globalAlpha = 1;
  }

  private renderWorldBackground(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    skyGrad.addColorStop(0, "#0f2a4a");
    skyGrad.addColorStop(1, "#1a4a7a");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Parallax layers
    for (const [i, key] of ["background-layer-1", "background-layer-2", "background-layer-3"].entries()) {
      const img = this.assets.get(key);
      if (!img) continue;
      const factor = [0.1, 0.3, 0.6][i];
      const x = -(this.worldX * factor) % W;
      ctx.drawImage(img, x, 0, W, H * 0.7);
      ctx.drawImage(img, x + W, 0, W, H * 0.7);
    }
  }

  private renderWorldTiles(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Simplified — just render ground for the cold open
    ctx.fillStyle = "#3a7a35";
    ctx.fillRect(0, H * 0.75, W, H * 0.25);
    ctx.fillStyle = "#6a8a55";
    ctx.fillRect(0, H * 0.75, W, 4);
  }

  private renderCharacter(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const playerH = H * 0.09;
    const playerW = playerH * 0.7;
    const playerX = W * 0.3;
    const playerY = H * 0.75 - playerH;

    // Idle bob
    const bob = Math.sin(this.phaseTimer * 2) * 4;

    // Startled jump-back during story beat
    const startleOffset = this.phase === "story-beat"
      ? -Math.abs(Math.sin(this.phaseTimer * 8)) * 20
      : 0;

    const img = this.assets.get("player-idle");
    if (img) {
      ctx.drawImage(img, playerX, playerY + bob + startleOffset, playerW, playerH);
    } else {
      ctx.fillStyle = "#ff7b35";
      ctx.fillRect(playerX, playerY + bob + startleOffset, playerW, playerH);
    }
  }

  async destroy(): Promise<void> {}
}

type ColdOpenPhase = "fade-in" | "world-reveal" | "story-beat" | "input-prompt";
```

Wire into `main.ts` — check if cold open should play:

```typescript
// In main.ts, replace initial scene load:
const coldOpenSeen = localStorage.getItem("forge_cold_open_seen");
if (!coldOpenSeen) {
  engine.loadScene(new ColdOpenScene(contentLoader, assetCache));
} else {
  engine.loadScene(new MenuScene(contentLoader, assetCache));
}
```

---

## Step 2: Tutorial Level Design Rules

The tutorial is NOT a separate system — it is Level 1 designed correctly.
The level generator needs these constraints for `levelNumber === 1`.

Update the level generator in `03b-platformer-engine.md` Step 2 for level 1:

```typescript
function generateLevel(levelNum: number, ...): PlatformerLevel {
  // Tutorial level (level 1) — special rules
  if (levelNum === 1) {
    return generateTutorialLevel();
  }
  // ... normal generation for levels 2+
}

/**
 * Tutorial level — teaches through design, not text.
 *
 * Principle: every obstacle the level introduces has a clear,
 * unavoidable solution. The player discovers they can jump
 * because there's a ledge they CANNOT pass without jumping.
 *
 * Structure:
 * Cols 0-4:   Flat ground — player gets comfortable with movement
 * Cols 5-7:   Single small platform to jump onto (introduces jump)
 * Cols 8-12:  Acorns at ground level (introduces collectibles)
 * Cols 13-15: Slightly wider gap (reinforces jump, harder)
 * Cols 16-20: First enemy — patrols a short range (introduces threat)
 * Cols 21-25: Platform with gem above it (rewards exploration)
 * Cols 26-28: Exit — clear visual marker, slightly elevated
 *
 * NO enemies that actively chase the player.
 * NO time limit.
 * NO move limit.
 * NO hazard tiles (spikes etc).
 * Three lives minimum.
 */
function generateTutorialLevel(): PlatformerLevel {
  const rows = 16, cols = 30;
  const tiles: TileId[][] = Array.from({ length: rows }, () =>
    Array(cols).fill(TILE.AIR)
  );

  // Ground
  for (let c = 0; c < cols; c++) {
    tiles[rows - 1][c] = TILE.SOLID;
    tiles[rows - 2][c] = TILE.SOLID;
  }

  // Small platform at col 5-7, row 11 (reachable with one jump)
  for (let c = 5; c <= 7; c++) tiles[11][c] = TILE.PLATFORM;

  // Wider platform at col 16-20, row 10
  for (let c = 16; c <= 20; c++) tiles[10][c] = TILE.PLATFORM;

  // Exit elevated on a platform
  tiles[11][28] = TILE.SOLID;
  tiles[11][27] = TILE.SOLID;
  tiles[10][28] = TILE.EXIT;

  return {
    id: 1,
    name: "Level 1",
    tiles,
    tileSize: 64,
    playerStart: { col: 2, row: rows - 3 },
    collectibles: [
      { col: 8, row: rows - 3, type: "acorn", value: 10 },
      { col: 10, row: rows - 3, type: "acorn", value: 10 },
      { col: 12, row: rows - 3, type: "acorn", value: 10 },
      { col: 18, row: 9, type: "gem", value: 50 },  // Above the wide platform
    ],
    enemies: [
      // One slow patrol enemy — easy to avoid
      { col: 16, row: rows - 3, type: "patrol", patrolRange: 2, speed: 50 }
    ],
    parallaxLayers: [
      { imageKey: "background-layer-1", scrollFactor: 0.1 },
      { imageKey: "background-layer-2", scrollFactor: 0.3 },
      { imageKey: "background-layer-3", scrollFactor: 0.6 },
    ],
    parTime: 180,    // 3 minutes — very generous
    musicKey: "gameplay-loop",
  };
}
```

---

## Step 3: Character Personality Layer

Personality is expressed through animation timing and response,
not through separate artwork. This layer adds personality to
the existing animation states the designer already assigned.

Write `projects/{project-id}/game/src/engine/CharacterPersonality.ts`:

```typescript
/**
 * Adds personality to the character through timing and reactions.
 * Works on top of whatever frames the designer assigned.
 * No new art needed — personality comes from how and when animations play.
 *
 * Personality types affect:
 * - Idle behavior (curious, nervous, confident)
 * - Hurt reaction (determined, scared, comical)
 * - Victory animation (modest, celebratory, exhausted)
 * - Wait behavior (what happens if player doesn't move for 5 seconds)
 */

export type PersonalityType = "curious" | "brave" | "cozy" | "energetic";

interface PersonalityConfig {
  idleVariantDelay: number;    // Seconds before idle variant plays
  idleVariants: string[];      // Additional idle animation keys
  hurtRecovery: "quick" | "slow" | "comedic";
  waitBehavior: WaitBehavior;
  jumpLandEffect: "stomp" | "gentle" | "bounce";
}

interface WaitBehavior {
  triggerAfterSeconds: number;
  animation: string;           // Animation state key
  lookAroundDuration: number;
}

const PERSONALITY_CONFIGS: Record<PersonalityType, PersonalityConfig> = {
  curious: {
    idleVariantDelay: 4,
    idleVariants: ["idle"],    // Looks left/right — use flip transform
    hurtRecovery: "quick",
    waitBehavior: { triggerAfterSeconds: 5, animation: "idle", lookAroundDuration: 2 },
    jumpLandEffect: "stomp",
  },
  brave: {
    idleVariantDelay: 6,
    idleVariants: ["idle"],
    hurtRecovery: "quick",
    waitBehavior: { triggerAfterSeconds: 8, animation: "idle", lookAroundDuration: 1 },
    jumpLandEffect: "stomp",
  },
  cozy: {
    idleVariantDelay: 3,
    idleVariants: ["idle"],
    hurtRecovery: "slow",
    waitBehavior: { triggerAfterSeconds: 4, animation: "idle", lookAroundDuration: 3 },
    jumpLandEffect: "gentle",
  },
  energetic: {
    idleVariantDelay: 2,
    idleVariants: ["idle", "run"],
    hurtRecovery: "quick",
    waitBehavior: { triggerAfterSeconds: 3, animation: "idle", lookAroundDuration: 1 },
    jumpLandEffect: "bounce",
  },
};

export class CharacterPersonality {
  private config: PersonalityConfig;
  private idleTimer: number = 0;
  private waitTimer: number = 0;
  private isWaiting: boolean = false;
  private lookDirection: number = 1;

  constructor(type: PersonalityType) {
    this.config = PERSONALITY_CONFIGS[type];
  }

  /**
   * Called every frame with the player's current movement state.
   * Returns personality modifiers to apply to the renderer.
   */
  update(dt: number, isMoving: boolean, isOnGround: boolean): PersonalityModifiers {
    const mods: PersonalityModifiers = {
      scaleX: 1,
      extraBobY: 0,
      tintColor: null,
    };

    if (!isMoving && isOnGround) {
      this.idleTimer += dt;
      this.waitTimer += dt;

      // Idle variant — subtle look-around using horizontal flip
      if (this.idleTimer > this.config.idleVariantDelay) {
        this.idleTimer = 0;
        this.lookDirection *= -1;
        mods.scaleX = this.lookDirection;
      }

      // Wait behavior — character gets impatient
      if (this.waitTimer > this.config.waitBehavior.triggerAfterSeconds) {
        this.isWaiting = true;
        // Slight extra idle bob to signal impatience
        mods.extraBobY = Math.sin(Date.now() / 200) * 3;
      }
    } else {
      this.idleTimer = 0;
      this.waitTimer = 0;
      this.isWaiting = false;
    }

    return mods;
  }

  /** Landing effect based on personality */
  getLandingEffect(): LandingEffect {
    switch (this.config.jumpLandEffect) {
      case "stomp":
        return { squishX: 1.3, squishY: 0.7, duration: 0.1 };
      case "gentle":
        return { squishX: 1.1, squishY: 0.95, duration: 0.15 };
      case "bounce":
        return { squishX: 1.2, squishY: 0.8, duration: 0.08 };
    }
  }

  /** Hurt recovery speed */
  getHurtDuration(): number {
    switch (this.config.hurtRecovery) {
      case "quick": return 0.4;
      case "slow":  return 0.8;
      case "comedic": return 1.2;
    }
  }
}

interface PersonalityModifiers {
  scaleX: number;
  extraBobY: number;
  tintColor: string | null;
}

interface LandingEffect {
  squishX: number;
  squishY: number;
  duration: number;
}
```

Wire into `PlatformerEngine.ts`:

```typescript
// Read personality from GDD
const personalityType = (gdd.characters.playerCharacter?.personalityType ?? "curious") as PersonalityType;
this.personality = new CharacterPersonality(personalityType);

// In renderPlayer():
const mods = this.personality.update(deltaTime, Math.abs(p.vx) > 10, p.onGround);
ctx.save();
if (mods.scaleX !== 1) {
  ctx.translate(screenX + p.width / 2, 0);
  ctx.scale(mods.scaleX, 1);
  ctx.translate(-(screenX + p.width / 2), 0);
}
ctx.drawImage(img, screenX, screenY + mods.extraBobY, p.width, p.height);
ctx.restore();
```

Add `personalityType` to the `CharacterDefinition` interface in `gdd.types.ts`:
```typescript
interface CharacterDefinition {
  name: string;
  role: "protagonist" | "guide" | "antagonist" | "npc";
  description: string;
  animationStates: string[];
  personalityType?: "curious" | "brave" | "cozy" | "energetic";  // ADD THIS
}
```

And add to the GDD generator prompt in `01-game-design.md` — infer personality from the game's mood:
```
cozy/relaxing themes → "cozy"
adventure/action themes → "brave"
fast/energetic themes → "energetic"
mystery/exploration themes → "curious"
```

---

## Step 4: Write Completion Status

Write `projects/{project-id}/player-experience-onboarding-agent-complete.json`:

```json
{
  "agent": "player-experience-onboarding-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "projects/{project-id}/game/src/scenes/ColdOpenScene.ts",
    "projects/{project-id}/game/src/engine/CharacterPersonality.ts"
  ],
  "filesModified": [
    "projects/{project-id}/game/src/main.ts",
    "projects/{project-id}/game/src/data/levels.ts",
    "packages/shared-types/src/gdd.types.ts"
  ],
  "tutorialLevelDesign": "Environmental — obstacles teach mechanics, no text popups",
  "coldOpenPlaysOnce": true,
  "personalityInferred": "From gdd.artStyle.mood → personalityType field",
  "nextAgent": "25-player-experience-retention.md"
}
```
