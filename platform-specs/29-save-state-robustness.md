# AGENT SPEC: Save State Robustness & Mid-Level Autosave
**Agent Name:** save-robustness-agent
**Reads:** existing game source + `gdd.json`
**Writes:** AutosaveManager, crash recovery, save migration system
**Depends On:** 03-game-engine.md complete

---

## The Problem

Current save system writes only on level complete.
Phone dies mid-level = all progress lost.
For puzzle and match-3 games this is a rage-quit event.
For idle games it means losing offline production time.

---

## Step 1: AutosaveManager

Write `projects/{project-id}/game/src/engine/AutosaveManager.ts`:

```typescript
const AUTOSAVE_KEY = "forge_autosave";
const CHECKPOINT_KEY = "forge_checkpoint";
const SAVE_INTERVAL_MS = 15000; // Every 15 seconds

export interface AutosaveState {
  projectId: string;
  levelId: number;
  playerX: number;
  playerY: number;
  score: number;
  collectiblesGathered: string[];  // IDs of collected items this level
  enemiesDefeated: string[];
  checkpointReached: number | null; // checkpoint tile column
  elapsedTimeMs: number;
  savedAt: number;
  appVersion: string;
}

/**
 * Autosaves mid-level state so the player can resume
 * after a crash, phone call, or battery death.
 *
 * Three save points:
 * 1. Periodic autosave every 15 seconds
 * 2. Checkpoint autosave when player touches a checkpoint tile
 * 3. Graceful save on app backgrounding (visibilitychange)
 */
export class AutosaveManager {
  private state: Partial<AutosaveState> = {};
  private intervalId: number | null = null;
  private projectId: string;

  constructor(projectId: string) {
    this.projectId = projectId;
    // Save when app backgrounds (player switches apps, phone locks)
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.save();
    });
    // Save on page unload (desktop browser close)
    window.addEventListener("beforeunload", () => this.save());
  }

  /** Call when a level starts */
  startLevel(levelId: number): void {
    this.state = {
      projectId: this.projectId,
      levelId,
      score: 0,
      collectiblesGathered: [],
      enemiesDefeated: [],
      checkpointReached: null,
      elapsedTimeMs: 0,
      savedAt: Date.now(),
      appVersion: import.meta.env.VITE_APP_VERSION ?? "1.0.0",
    };
    // Start periodic autosave
    this.intervalId = window.setInterval(() => this.save(), SAVE_INTERVAL_MS);
  }

  /** Call every frame with current game state */
  update(partial: Partial<AutosaveState>): void {
    Object.assign(this.state, partial);
  }

  /** Call when player reaches a checkpoint tile */
  reachCheckpoint(checkpointCol: number): void {
    this.state.checkpointReached = checkpointCol;
    this.save(); // Immediate save at checkpoint
  }

  /** Call on level complete or death — clear the mid-level state */
  clearLevel(): void {
    localStorage.removeItem(AUTOSAVE_KEY);
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.state = {};
  }

  /** Save current state immediately */
  save(): void {
    if (!this.state.levelId) return;
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
        ...this.state,
        savedAt: Date.now(),
      }));
    } catch (e) {
      // Storage full — try clearing old data
      this.pruneOldSaves();
    }
  }

  /**
   * Check if there is a resumable autosave for this project.
   * Returns null if no save or save is too old (>24 hours).
   */
  getResumable(): AutosaveState | null {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const saved: AutosaveState = JSON.parse(raw);
      if (saved.projectId !== this.projectId) return null;
      // Don't resume saves older than 24 hours
      if (Date.now() - saved.savedAt > 86400000) {
        localStorage.removeItem(AUTOSAVE_KEY);
        return null;
      }
      return saved;
    } catch { return null; }
  }

  private pruneOldSaves(): void {
    // Remove the autosave to free space — better to lose mid-level than crash
    localStorage.removeItem(AUTOSAVE_KEY);
    localStorage.removeItem(CHECKPOINT_KEY);
  }
}
```

---

## Step 2: Resume Prompt on Load

Add to `MenuScene.ts` or `BootScene.ts` init:

```typescript
const autosave = autosaveManager.getResumable();
if (autosave) {
  this.showResumePrompt(autosave);
}

renderResumePrompt(ctx: CanvasRenderingContext2D, save: AutosaveState): void {
  const W = 540, H = 960;
  // Overlay
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  ctx.fillRect(0, 0, W, H);

  // Card
  ctx.fillStyle = "#1a2030";
  ctx.beginPath();
  ctx.roundRect(40, H/2 - 140, W - 80, 280, 16);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px Arial";
  ctx.textAlign = "center";
  ctx.fillText("Resume where you left off?", W/2, H/2 - 80);

  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = "15px Arial";
  const mins = Math.round(save.elapsedTimeMs / 60000);
  ctx.fillText(`Level ${save.levelId} · ${mins} min played · ${save.score} pts`, W/2, H/2 - 44);

  if (save.checkpointReached !== null) {
    ctx.fillStyle = "#22c55e";
    ctx.font = "13px Arial";
    ctx.fillText("✓ Checkpoint saved", W/2, H/2 - 16);
  }

  // Buttons
  // Resume button — tap to resume from checkpoint or beginning of level
  // New Game button — discard autosave and start fresh
}
```

---

## Step 3: Save Migration System

When the game updates and save data structure changes,
old saves need to be migrated rather than corrupted.

Write `projects/{project-id}/game/src/engine/SaveMigration.ts`:

```typescript
/**
 * Migrates save data between app versions.
 * Add a new migration function each time the save structure changes.
 * Migrations run in order — each receives the previous version's data.
 */

type MigrationFn = (data: Record<string, unknown>) => Record<string, unknown>;

const MIGRATIONS: Record<string, MigrationFn> = {
  "1.0.0": (data) => data,  // baseline
  "1.1.0": (data) => ({     // example: added 'coins' field in v1.1.0
    ...data,
    coins: data.coins ?? 0,
  }),
  "1.2.0": (data) => ({     // example: renamed 'highScore' to 'bestScore'
    ...data,
    bestScore: data.highScore ?? data.bestScore ?? 0,
    highScore: undefined,
  }),
};

export class SaveMigration {
  static migrate(
    data: Record<string, unknown>,
    fromVersion: string,
    toVersion: string
  ): Record<string, unknown> {
    const versions = Object.keys(MIGRATIONS).sort();
    const fromIdx = versions.indexOf(fromVersion);
    const toIdx = versions.indexOf(toVersion);

    if (fromIdx === -1 || fromIdx >= toIdx) return data;

    let result = data;
    for (const version of versions.slice(fromIdx + 1, toIdx + 1)) {
      result = MIGRATIONS[version](result);
      console.log(`Migrated save from ${fromVersion} → ${version}`);
    }
    return result;
  }
}
```

---

## Completion Status

Write `save-robustness-agent-complete.json`:

```json
{
  "agent": "save-robustness-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "src/engine/AutosaveManager.ts",
    "src/engine/SaveMigration.ts"
  ],
  "autosaveIntervalSeconds": 15,
  "checkpointSave": true,
  "backgroundSave": true,
  "resumePromptAdded": true,
  "migrationSystemAdded": true
}
```
