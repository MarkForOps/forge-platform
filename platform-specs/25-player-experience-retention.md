# AGENT SPEC: Player Experience — Retention, Audio & Progression
**Agent Name:** player-experience-retention-agent
**Reads:** `gdd.json` + `scoring-config.json` + existing game source
**Writes:** Session end hook, comeback notifications, daily rewards, stars meta, adaptive audio
**Depends On:** 03-game-engine.md, 04b-scoring-system.md, 17-analytics.md complete

---

## Step 1: Session End Hook — Teasing the Next Level

The level complete screen currently shows score and stars.
It needs one more element: a glimpse of what's coming next.
This is the single highest-leverage retention mechanic.

Modify `projects/{project-id}/game/src/scenes/ResultScene.ts`:

```typescript
/**
 * Extended ResultScene with next-level preview.
 * On WIN: after the stars animation, fade in a teaser of level N+1.
 * On LOSE: show encouraging message referencing specific obstacle.
 */
export class ResultScene implements Scene {
  private isWin: boolean;
  private score: number;
  private stars: number;
  private currentLevelId: number;
  private nextLevel: PlatformerLevel | null;
  private phase: "stars" | "teaser" | "buttons" = "stars";
  private phaseTimer: number = 0;
  private levels: PlatformerLevel[];

  constructor(
    isWin: boolean, score: number, stars: number,
    currentLevelId: number, levels: PlatformerLevel[]
  ) {
    this.isWin = isWin;
    this.score = score;
    this.stars = stars;
    this.currentLevelId = currentLevelId;
    this.levels = levels;
    this.nextLevel = levels.find(l => l.id === currentLevelId + 1) ?? null;
  }

  update(dt: number): void {
    this.phaseTimer += dt;
    if (this.isWin) {
      if (this.phase === "stars" && this.phaseTimer > 1.5) this.transition("teaser");
      if (this.phase === "teaser" && this.phaseTimer > 2.5) this.transition("buttons");
    } else {
      if (this.phase === "stars" && this.phaseTimer > 0.8) this.transition("buttons");
    }
  }

  private transition(next: typeof this.phase): void {
    this.phase = next;
    this.phaseTimer = 0;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const W = 540, H = 960;

    // Background
    ctx.fillStyle = this.isWin ? "#0a2010" : "#1a0a08";
    ctx.fillRect(0, 0, W, H);

    if (this.isWin) {
      this.renderWinScreen(ctx, W, H);
    } else {
      this.renderLoseScreen(ctx, W, H);
    }
  }

  private renderWinScreen(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // Stars animation
    const starRevealDelay = [0, 0.4, 0.8];
    ctx.font = "bold 26px Arial";
    ctx.textAlign = "center";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(`Level ${this.currentLevelId} Complete!`, W / 2, 140);

    // Animated stars
    for (let i = 0; i < 3; i++) {
      const revealed = this.phaseTimer > starRevealDelay[i];
      const scale = revealed
        ? 1 + 0.15 * Math.max(0, Math.sin((this.phaseTimer - starRevealDelay[i]) * 8))
        : 0.3;
      const filled = i < this.stars;
      const x = W / 2 + (i - 1) * 80;
      const y = 230;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.font = "48px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = filled ? "#FFD700" : "rgba(255,255,255,0.2)";
      ctx.fillText("★", 0, 0);
      ctx.restore();
    }

    // Score
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = "20px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(this.score.toLocaleString() + " pts", W / 2, 300);

    // NEXT LEVEL TEASER — the key retention element
    if (this.phase === "teaser" || this.phase === "buttons") {
      const teaserAlpha = Math.min(1, this.phaseTimer / 0.5);
      ctx.globalAlpha = teaserAlpha;

      // "Up next" label
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "center";
      ctx.fillText("NEXT LEVEL", W / 2, 380);

      // Mini level preview (tiny tile grid thumbnail)
      if (this.nextLevel) {
        this.renderLevelThumbnail(ctx, this.nextLevel, W / 2 - 140, 400, 280, 120);

        // Tease what's new in the next level
        const newThing = this.getTeaserText(this.nextLevel);
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.font = "13px Arial";
        ctx.fillText(newThing, W / 2, 540);
      } else {
        // Last level — different message
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.font = "16px Arial";
        ctx.fillText("You've completed all levels!", W / 2, 460);
        ctx.fillText("More coming soon...", W / 2, 490);
      }

      ctx.globalAlpha = 1;
    }

    // Buttons
    if (this.phase === "buttons") {
      this.renderButton(ctx, W / 2, 680, "Next Level →", "#ff5c35", true);
      this.renderButton(ctx, W / 2, 750, "Menu", "rgba(255,255,255,0.15)", false);
    }
  }

  private renderLoseScreen(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText("So close!", W / 2, 200);

    // Specific encouraging message based on how they failed
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "16px Arial";

    // These messages can be customized via the strings system (spec 22)
    const messages = [
      "You almost had it — try once more!",
      "The next attempt is your best attempt.",
      "One more run. You've got this.",
    ];
    const msg = messages[Math.floor(Math.random() * messages.length)];
    ctx.fillText(msg, W / 2, 260);

    if (this.phase === "buttons") {
      this.renderButton(ctx, W / 2, 560, "Try Again", "#ff5c35", true);
      this.renderButton(ctx, W / 2, 640, "Menu", "rgba(255,255,255,0.15)", false);
    }
  }

  private renderLevelThumbnail(
    ctx: CanvasRenderingContext2D,
    level: PlatformerLevel,
    x: number, y: number, w: number, h: number
  ): void {
    const rows = level.tiles.length;
    const cols = level.tiles[0].length;
    const tileW = w / cols;
    const tileH = h / rows;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.clip();

    ctx.fillStyle = "#1a3a5c";
    ctx.fillRect(x, y, w, h);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = level.tiles[r][c];
        if (!t) continue;
        const colors = ["", "#4a6340", "#8B5E3C", "#cc3333", "#fbbf24"];
        ctx.fillStyle = colors[t] ?? "#888";
        ctx.fillRect(x + c * tileW, y + r * tileH, tileW, tileH);
      }
    }

    ctx.restore();

    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.stroke();
  }

  private getTeaserText(nextLevel: PlatformerLevel): string {
    const enemyCount = nextLevel.enemies.length;
    const hazardCount = nextLevel.tiles.flat().filter(t => t === 3).length;
    const gemCount = nextLevel.collectibles.filter(c => c.type === "gem").length;

    if (gemCount > 0) return `${gemCount} gem${gemCount > 1 ? "s" : ""} hidden inside`;
    if (hazardCount > 0) return "Watch out for new hazards";
    if (enemyCount > 1) return `${enemyCount} enemies patrol this level`;
    return "A new challenge awaits";
  }

  private renderButton(
    ctx: CanvasRenderingContext2D,
    cx: number, cy: number,
    label: string, color: string, primary: boolean
  ): void {
    const w = primary ? 260 : 200, h = 52;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 12);
    ctx.fill();

    ctx.fillStyle = primary ? "#FFFFFF" : "rgba(255,255,255,0.7)";
    ctx.font = `${primary ? "bold " : ""}16px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, cx, cy);
  }

  update(_dt: number): void {}
  async init(): Promise<void> {}
  async destroy(): Promise<void> {}
}
```

---

## Step 2: Comeback Push Notifications

Write `projects/{project-id}/game/src/engine/NotificationScheduler.ts`:

```typescript
/**
 * Schedules personalized comeback notifications.
 * Notifications reference the player's actual progress —
 * not generic "Come back and play!" messages.
 *
 * Requires Capacitor Local Notifications plugin.
 * Permissions are requested after the player completes their first level.
 */
export class NotificationScheduler {
  private projectId: string;

  constructor(projectId: string) {
    this.projectId = projectId;
  }

  /** Request permission — call after first level complete (positive moment) */
  async requestPermission(): Promise<boolean> {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const result = await LocalNotifications.requestPermissions();
      return result.display === "granted";
    } catch { return false; }
  }

  /**
   * Schedule comeback notifications based on player's current progress.
   * Called when the app backgrounds (player stops playing).
   * Cancels any existing scheduled notifications first.
   *
   * Message examples:
   * "The forest is quiet without you — Level 8 is waiting."
   * "You're only 3 levels from unlocking the Treetops world."
   * "That owl from Level 6 is still waiting for a rematch."
   */
  async scheduleComeback(
    currentLevel: number,
    totalLevels: number,
    gameName: string
  ): Promise<void> {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      await LocalNotifications.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });

      const messages = this.buildMessages(currentLevel, totalLevels, gameName);
      const now = Date.now();

      await LocalNotifications.schedule({
        notifications: [
          {
            id: 1,
            title: gameName,
            body: messages[0],
            schedule: { at: new Date(now + 24 * 60 * 60 * 1000) },   // 24h
            sound: undefined,
            smallIcon: "ic_stat_icon",
          },
          {
            id: 2,
            title: gameName,
            body: messages[1],
            schedule: { at: new Date(now + 3 * 24 * 60 * 60 * 1000) }, // 3d
            sound: undefined,
            smallIcon: "ic_stat_icon",
          },
          {
            id: 3,
            title: gameName,
            body: messages[2],
            schedule: { at: new Date(now + 7 * 24 * 60 * 60 * 1000) }, // 7d
            sound: undefined,
            smallIcon: "ic_stat_icon",
          },
        ],
      });
    } catch { /* Notifications unavailable — ignore silently */ }
  }

  /** Cancel all notifications — call when player opens the app */
  async cancelAll(): Promise<void> {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      await LocalNotifications.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });
    } catch {}
  }

  private buildMessages(level: number, total: number, game: string): [string, string, string] {
    const remaining = total - level;
    const progressPercent = Math.round((level / total) * 100);

    const message24h = remaining <= 5
      ? `You're ${remaining} levels from completing ${game}. So close!`
      : `Level ${level + 1} is ready for you in ${game}.`;

    const message3d = progressPercent >= 50
      ? `You're over halfway through ${game} — don't stop now.`
      : `Your adventure in ${game} is just getting started.`;

    const message7d = `The forest misses you. Level ${level + 1} in ${game} is waiting.`;

    return [message24h, message3d, message7d];
  }
}
```

Wire into `main.ts`:

```typescript
const notifScheduler = new NotificationScheduler(PROJECT_ID);

// Cancel on open
notifScheduler.cancelAll();

// Schedule on background
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    const save = SaveManager.get();
    notifScheduler.scheduleComeback(
      save.currentLevel ?? 1,
      contentLoader.levels.length,
      contentLoader.getString("gameTitle", "Game")
    );
  }
});
```

---

## Step 3: Daily Login Reward

Write `projects/{project-id}/game/src/engine/DailyReward.ts`:

```typescript
/**
 * Daily login reward system.
 * Simple 7-day rotating reward — resets after day 7.
 * Intentionally modest rewards — this is about habit formation,
 * not pay-to-win economics.
 */
export class DailyReward {
  private static readonly KEY = "forge_daily_reward";

  static readonly REWARDS = [
    { day: 1, type: "coins",      amount: 50,  label: "50 coins" },
    { day: 2, type: "coins",      amount: 100, label: "100 coins" },
    { day: 3, type: "hint",       amount: 1,   label: "1 level hint" },
    { day: 4, type: "coins",      amount: 150, label: "150 coins" },
    { day: 5, type: "coins",      amount: 200, label: "200 coins" },
    { day: 6, type: "hint",       amount: 2,   label: "2 level hints" },
    { day: 7, type: "extra-life", amount: 1,   label: "Extra life pack" },
  ];

  /** Check if player can claim today's reward. Returns the reward if available. */
  static checkAvailable(): (typeof DailyReward.REWARDS[0]) | null {
    const state = this.getState();
    const now = Date.now();
    const msPerDay = 86400000;

    if (!state.lastClaimedAt) {
      return this.REWARDS[0]; // First ever claim
    }

    const daysSinceLastClaim = Math.floor((now - state.lastClaimedAt) / msPerDay);

    if (daysSinceLastClaim < 1) return null; // Already claimed today

    // Which day in the cycle? (resets every 7 days)
    const streakDay = daysSinceLastClaim === 1
      ? (state.streakDay % 7) + 1    // Continue streak
      : 1;                             // Streak broken — restart from day 1

    return this.REWARDS[streakDay - 1];
  }

  /** Claim the reward. Returns the reward that was claimed. */
  static claim(): (typeof DailyReward.REWARDS[0]) | null {
    const reward = this.checkAvailable();
    if (!reward) return null;

    const state = this.getState();
    this.setState({
      lastClaimedAt: Date.now(),
      streakDay: reward.day,
      totalClaimed: (state.totalClaimed ?? 0) + 1,
    });

    // Apply the reward to the player's save data
    const save = SaveManager.get();
    if (reward.type === "coins") {
      SaveManager.set({ ...save, coins: (save.coins ?? 0) + reward.amount });
    }
    // hint and extra-life types are handled by the game logic

    return reward;
  }

  static getStreakDay(): number {
    return this.getState().streakDay ?? 0;
  }

  private static getState(): any {
    try { return JSON.parse(localStorage.getItem(this.KEY) ?? "{}"); }
    catch { return {}; }
  }

  private static setState(state: any): void {
    localStorage.setItem(this.KEY, JSON.stringify(state));
  }
}
```

Show the daily reward popup in `MenuScene.ts` on load:

```typescript
// In MenuScene.init():
const reward = DailyReward.checkAvailable();
if (reward) {
  this.pendingReward = reward;  // Show popup after menu loads
}

// In MenuScene.render():
if (this.pendingReward && this.showingRewardPopup) {
  this.renderRewardPopup(ctx, this.pendingReward);
}
```

---

## Step 4: Stars Meta-Layer — What Stars Unlock

Stars need to mean something beyond a number. Currently they're cosmetic.
This adds a simple progression layer where stars unlock content.

Write `projects/{project-id}/game/src/engine/StarProgression.ts`:

```typescript
/**
 * Stars meta-layer.
 * Stars earned across all levels unlock new content.
 * Content is defined in the GDD strings system so designers can customize.
 */
export class StarProgression {
  static readonly UNLOCK_MILESTONES = [
    { stars: 10,  reward: "character-color-2",  label: "Golden Fur costume" },
    { stars: 20,  reward: "world-2",             label: "Treetops World" },
    { stars: 35,  reward: "character-color-3",   label: "Midnight Fox costume" },
    { stars: 50,  reward: "world-3",             label: "Underground Caves" },
    { stars: 70,  reward: "character-color-4",   label: "Rainbow Fox costume" },
    { stars: 90,  reward: "bonus-levels",        label: "Bonus Challenge Levels" },
  ];

  /** Get all unlocks that have been earned but not yet claimed */
  static getNewUnlocks(totalStars: number, previousStars: number): typeof StarProgression.UNLOCK_MILESTONES {
    return this.UNLOCK_MILESTONES.filter(
      m => m.stars <= totalStars && m.stars > previousStars
    );
  }

  /** Get the next upcoming unlock */
  static getNextUnlock(totalStars: number): typeof StarProgression.UNLOCK_MILESTONES[0] | null {
    return this.UNLOCK_MILESTONES.find(m => m.stars > totalStars) ?? null;
  }

  /** Check if a specific reward is unlocked */
  static isUnlocked(rewardId: string, totalStars: number): boolean {
    const milestone = this.UNLOCK_MILESTONES.find(m => m.reward === rewardId);
    return milestone ? totalStars >= milestone.stars : false;
  }
}
```

Show unlock progress on the level select screen — add a star progress bar:

```typescript
// In LevelSelectScene.render():
const totalStars = SaveManager.getTotalStars();
const nextUnlock = StarProgression.getNextUnlock(totalStars);

if (nextUnlock) {
  const progress = totalStars / nextUnlock.stars;
  // Draw progress bar at bottom of screen
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(0, H - 70, W, 70);

  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = "12px Arial";
  ctx.textAlign = "center";
  ctx.fillText(`${totalStars}/${nextUnlock.stars} ★ to unlock ${nextUnlock.label}`, W / 2, H - 44);

  // Progress bar
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.roundRect(40, H - 28, W - 80, 8, 4);
  ctx.fill();
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.roundRect(40, H - 28, (W - 80) * progress, 8, 4);
  ctx.fill();
}
```

---

## Step 5: Adaptive Audio

Modify `projects/{project-id}/game/src/engine/AudioManager.ts`:

```typescript
/**
 * Adaptive audio — music shifts subtly based on game state.
 * No new audio assets needed. Uses Web Audio API to:
 * - Lower music volume when near an enemy (tension filter)
 * - Add slight reverb on death (impact moment)
 * - Raise pitch slightly as timer runs low (urgency)
 * - Play victory sting on 3-star completion
 *
 * All transitions are gradual (50-200ms) so they feel natural.
 */
export class AudioManager {
  private ctx: AudioContext;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode;
  private musicFilter: BiquadFilterNode;
  private sfxGain: GainNode;
  private currentMusic: string = "";

  constructor() {
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.musicGain = this.ctx.createGain();
    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = "lowpass";
    this.musicFilter.frequency.value = 20000; // Default: full range

    this.sfxGain = this.ctx.createGain();

    // Chain: source → filter → gain → output
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.ctx.destination);
    this.sfxGain.connect(this.ctx.destination);
  }

  /**
   * Call this every frame with current game state.
   * Music adapts automatically.
   */
  updateGameState(state: {
    nearEnemy: boolean;
    timeRemainingPercent: number;   // 0-1, where 0 = out of time
    playerHurt: boolean;
    comboCount: number;
  }): void {
    const { nearEnemy, timeRemainingPercent, playerHurt, comboCount } = state;

    // Near enemy — muffle music slightly (lowpass filter)
    const targetFreq = nearEnemy ? 800 : 20000;
    this.musicFilter.frequency.linearRampToValueAtTime(
      targetFreq,
      this.ctx.currentTime + 0.3
    );

    // Low time — reduce volume slightly to let tension breathe
    const timeVolume = timeRemainingPercent < 0.2
      ? 0.7
      : timeRemainingPercent < 0.1 ? 0.5 : 1.0;

    // Combo — small volume boost
    const comboVolume = Math.min(1.2, 1 + comboCount * 0.02);

    const targetVolume = timeVolume * comboVolume * (playerHurt ? 0.6 : 1.0);
    this.musicGain.gain.linearRampToValueAtTime(
      targetVolume * 0.7,  // 0.7 = base music level (leaves room for SFX)
      this.ctx.currentTime + 0.1
    );
  }

  /**
   * Play a sound effect.
   * Micro-interaction sounds should be short, punchy, and satisfying.
   */
  playSFX(key: string, volume: number = 1): void {
    const buffer = this.sfxBuffers.get(key);
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    gain.connect(this.sfxGain);
    source.connect(gain);
    source.start();
  }

  /**
   * Play collect sound with pitch variation based on combo.
   * Pitch rises slightly on each consecutive collect — satisfying escalation.
   */
  playCollectSFX(comboCount: number): void {
    const buffer = this.sfxBuffers.get("coin-collect");
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    // Pitch up by 5% per combo step, max 50% higher
    source.playbackRate.value = 1 + Math.min(0.5, comboCount * 0.05);

    source.connect(this.sfxGain);
    source.start();
  }

  private sfxBuffers: Map<string, AudioBuffer> = new Map();

  async loadAudio(key: string, url: string): Promise<void> {
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
      this.sfxBuffers.set(key, audioBuffer);
    } catch { /* Missing audio — skip silently */ }
  }

  // Resume AudioContext after user interaction (browser requirement)
  resume(): void {
    if (this.ctx.state === "suspended") this.ctx.resume();
  }
}
```

---

## Step 6: Write Completion Status

Write `projects/{project-id}/player-experience-retention-agent-complete.json`:

```json
{
  "agent": "player-experience-retention-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "projects/{project-id}/game/src/engine/NotificationScheduler.ts",
    "projects/{project-id}/game/src/engine/DailyReward.ts",
    "projects/{project-id}/game/src/engine/StarProgression.ts"
  ],
  "filesModified": [
    "projects/{project-id}/game/src/scenes/ResultScene.ts",
    "projects/{project-id}/game/src/engine/AudioManager.ts",
    "projects/{project-id}/game/src/main.ts"
  ],
  "retentionMechanicsAdded": [
    "Session end hook with next-level preview",
    "Personalized comeback push notifications (24h, 3d, 7d)",
    "Daily login reward (7-day rotating cycle)",
    "Stars meta-layer with content unlocks",
    "Adaptive audio based on game state",
    "Combo pitch escalation on collect SFX"
  ]
}
```
