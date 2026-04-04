# AGENT SPEC: Scoring System Builder
**Agent Name:** scoring-agent
**Reads:** `gdd.json` + `character-manifest.json`
**Writes:** `scoring-config.json` + `src/systems/ScoringSystem.ts`
**Depends On:** 01-game-design.md complete
**Works With:** 03b-platformer-engine.md (engine imports ScoringSystem)

---

## Who This Serves

A vibe game designer. They want:
- "Players get points for collecting acorns"
- "Bonus points for finishing fast"
- "Combo multiplier when you collect 5 in a row"
- "High score saved and shown on main menu"
- "3 stars if you beat par time, 2 stars otherwise, 1 star just for finishing"

They do NOT want to write code. They configure this through UI.

---

## Step 1: Scoring Config UI (Frontend)

Build `apps/web/src/components/game/ScoringDesigner.tsx`:

```tsx
/**
 * Visual scoring rule designer.
 * User defines what earns points, multipliers, and win conditions.
 * No code required.
 */
export function ScoringDesigner({
  genre,
  collectibleTypes,
  onSave,
}: {
  genre: string;
  collectibleTypes: string[];
  onSave: (config: ScoringConfig) => void;
}) {
  const [config, setConfig] = useState<ScoringConfig>(defaultConfig(genre));

  return (
    <div className="max-w-2xl mx-auto p-8 space-y-8">
      <div>
        <h2 className="text-2xl font-bold mb-1">Points & Scoring</h2>
        <p className="text-gray-400">What earns points in your game?</p>
      </div>

      {/* Collectible points */}
      <Section title="Collectibles">
        {collectibleTypes.map(type => (
          <PointRow
            key={type}
            label={`Collecting a ${type}`}
            value={config.collectiblePoints[type] ?? 10}
            onChange={(v) => setConfig(prev => ({
              ...prev,
              collectiblePoints: { ...prev.collectiblePoints, [type]: v }
            }))}
          />
        ))}
      </Section>

      {/* Time bonus */}
      <Section title="Speed Bonus">
        <Toggle
          label="Award bonus points for finishing fast"
          value={config.timeBonusEnabled}
          onChange={(v) => setConfig(prev => ({ ...prev, timeBonusEnabled: v }))}
        />
        {config.timeBonusEnabled && (
          <>
            <PointRow
              label="Maximum time bonus"
              value={config.timeBonusMax}
              onChange={(v) => setConfig(prev => ({ ...prev, timeBonusMax: v }))}
            />
            <p className="text-xs text-gray-500">
              Players earn the full bonus if they finish within par time,
              scaling down to zero at 2× par time.
            </p>
          </>
        )}
      </Section>

      {/* Combo multiplier */}
      <Section title="Combo Multiplier">
        <Toggle
          label="Multiply points when collecting in a row"
          value={config.comboEnabled}
          onChange={(v) => setConfig(prev => ({ ...prev, comboEnabled: v }))}
        />
        {config.comboEnabled && (
          <div className="space-y-3 mt-3">
            <PointRow
              label="Combo activates after N collects"
              value={config.comboThreshold}
              min={2} max={10}
              onChange={(v) => setConfig(prev => ({ ...prev, comboThreshold: v }))}
            />
            <PointRow
              label="Multiplier (e.g. 2 = double points)"
              value={config.comboMultiplier}
              min={1.5} max={5} step={0.5}
              onChange={(v) => setConfig(prev => ({ ...prev, comboMultiplier: v }))}
            />
          </div>
        )}
      </Section>

      {/* Star rating thresholds */}
      <Section title="Star Rating">
        <p className="text-sm text-gray-400 mb-4">
          How many points does a player need to earn each star?
        </p>
        <StarThresholdRow
          stars={3}
          label="3 stars (perfect)"
          value={config.starThresholds[3]}
          onChange={(v) => setConfig(prev => ({
            ...prev, starThresholds: { ...prev.starThresholds, 3: v }
          }))}
        />
        <StarThresholdRow
          stars={2}
          label="2 stars (good)"
          value={config.starThresholds[2]}
          onChange={(v) => setConfig(prev => ({
            ...prev, starThresholds: { ...prev.starThresholds, 2: v }
          }))}
        />
        <p className="text-xs text-gray-500 mt-2">
          1 star is awarded for completing the level regardless of score.
        </p>
      </Section>

      {/* High score */}
      <Section title="High Score">
        <Toggle
          label="Show high score on main menu"
          value={config.showHighScore}
          onChange={(v) => setConfig(prev => ({ ...prev, showHighScore: v }))}
        />
        <Toggle
          label="Show leaderboard (top 10 scores)"
          value={config.leaderboardEnabled}
          onChange={(v) => setConfig(prev => ({ ...prev, leaderboardEnabled: v }))}
        />
      </Section>

      <button
        onClick={() => onSave(config)}
        className="w-full py-4 bg-purple-600 hover:bg-purple-500 rounded-xl font-semibold text-lg"
      >
        Save Scoring Rules →
      </button>
    </div>
  );
}

function defaultConfig(genre: string): ScoringConfig {
  return {
    collectiblePoints: { acorn: 10, coin: 10, gem: 25 },
    timeBonusEnabled: genre === "platformer" || genre === "runner",
    timeBonusMax: 500,
    comboEnabled: false,
    comboThreshold: 5,
    comboMultiplier: 2,
    starThresholds: { 3: 800, 2: 400 },
    showHighScore: true,
    leaderboardEnabled: false,
  };
}
```

---

## Step 2: Write the Scoring Config JSON

After the designer submits, write `scoring-config.json`:

```json
{
  "version": "1.0",
  "collectiblePoints": {
    "acorn": 10,
    "coin": 10,
    "gem": 25
  },
  "timeBonusEnabled": true,
  "timeBonusMax": 500,
  "timeBonusFormula": "max(0, timeBonusMax * (1 - elapsedTime / (parTime * 2)))",
  "comboEnabled": true,
  "comboThreshold": 5,
  "comboMultiplier": 2,
  "comboResetOnMiss": true,
  "starThresholds": {
    "3": 800,
    "2": 400,
    "1": 0
  },
  "showHighScore": true,
  "leaderboardEnabled": false,
  "pointDisplayFormat": "compact"
}
```

---

## Step 3: Implement ScoringSystem.ts

Write `src/systems/ScoringSystem.ts`:

```typescript
import scoringConfig from "../data/scoring-config.json";

/**
 * Scoring system that reads from designer-configured rules.
 * All point values come from scoring-config.json, never hardcoded.
 */
export class ScoringSystem {
  private score: number = 0;
  private highScore: number = 0;
  private comboCount: number = 0;
  private levelStartTime: number = Date.now();
  private parTime: number; // seconds

  constructor(parTime: number) {
    this.parTime = parTime;
    this.highScore = this.loadHighScore();
  }

  /** Called when a collectible is picked up */
  onCollect(type: string): { points: number; combo: number; multiplier: number } {
    const basePoints = scoringConfig.collectiblePoints[type] ?? 10;
    let multiplier = 1;

    if (scoringConfig.comboEnabled) {
      this.comboCount++;
      if (this.comboCount >= scoringConfig.comboThreshold) {
        multiplier = scoringConfig.comboMultiplier;
      }
    }

    const points = Math.floor(basePoints * multiplier);
    this.score += points;

    return { points, combo: this.comboCount, multiplier };
  }

  /** Called when player misses or gets hurt — resets combo */
  onMiss(): void {
    if (scoringConfig.comboEnabled && scoringConfig.comboResetOnMiss) {
      this.comboCount = 0;
    }
  }

  /** Called when level completes — adds time bonus */
  onLevelComplete(): { timeBonus: number; finalScore: number; stars: number } {
    let timeBonus = 0;

    if (scoringConfig.timeBonusEnabled) {
      const elapsed = (Date.now() - this.levelStartTime) / 1000;
      // Formula from config: max(0, timeBonusMax * (1 - elapsed / (parTime * 2)))
      timeBonus = Math.max(
        0,
        Math.floor(
          scoringConfig.timeBonusMax * (1 - elapsed / (this.parTime * 2))
        )
      );
      this.score += timeBonus;
    }

    const stars = this.calculateStars();
    this.saveHighScore();

    return { timeBonus, finalScore: this.score, stars };
  }

  private calculateStars(): number {
    const { starThresholds } = scoringConfig;
    if (this.score >= starThresholds["3"]) return 3;
    if (this.score >= starThresholds["2"]) return 2;
    return 1;
  }

  private loadHighScore(): number {
    return parseInt(localStorage.getItem("highScore") ?? "0", 10);
  }

  private saveHighScore(): void {
    if (this.score > this.highScore) {
      localStorage.setItem("highScore", this.score.toString());
      this.highScore = this.score;
    }
  }

  get currentScore(): number { return this.score; }
  get currentHighScore(): number { return this.highScore; }
  get currentCombo(): number { return this.comboCount; }
  get isNewHighScore(): boolean { return this.score > this.highScore; }
}
```

---

## Step 4: HUD Rendering for Scoring

Update `src/ui/HUD.ts` to render scoring info:

```typescript
export class HUD {
  private scoring: ScoringSystem;

  render(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    const margin = 20;
    ctx.save();

    // Score (top left)
    ctx.font = "bold 32px Arial";
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 4;
    ctx.fillText(`${this.scoring.currentScore}`, margin, margin + 32);

    // High score (smaller, below score)
    if (scoringConfig.showHighScore) {
      ctx.font = "16px Arial";
      ctx.fillStyle = "#FFD700";
      ctx.fillText(`Best: ${this.scoring.currentHighScore}`, margin, margin + 56);
    }

    // Combo indicator (top center, only when active)
    if (this.scoring.currentCombo >= scoringConfig.comboThreshold) {
      ctx.textAlign = "center";
      ctx.font = "bold 28px Arial";
      ctx.fillStyle = "#FF6B6B";
      ctx.fillText(
        `${this.scoring.currentCombo}x COMBO!`,
        canvasW / 2,
        margin + 40
      );
    }

    ctx.restore();
  }
}
```

---

## Step 5: Write Completion Status

Write `/projects/{project-id}/scoring-agent-complete.json`:

```json
{
  "agent": "scoring-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "scoringConfigPath": "scoring-config.json",
  "systemPath": "game/src/systems/ScoringSystem.ts",
  "featuresEnabled": {
    "collectiblePoints": true,
    "timeBonus": true,
    "combo": false,
    "highScore": true,
    "leaderboard": false
  },
  "nextAgent": "Engine agent reads scoring-config.json and imports ScoringSystem"
}
```
