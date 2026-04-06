# AGENT SPEC: Leaderboards & Cross-Device Player Accounts
**Agent Name:** leaderboard-agent
**Reads:** This file + `gdd.json` + `scoring-config.json`
**Writes:** Player account system, leaderboard backend, in-game UI, platform dashboard
**Depends On:** 09-backend-api.md, 10-database.md, 04b-scoring-system.md all complete
**Run After:** First game has real players (leaderboard is meaningless before ~50 active users)

---

## Design Philosophy

A leaderboard with 12 entries is worse than no leaderboard.
It signals a dead game. This spec builds leaderboards with a
**smart activation threshold** — the leaderboard UI only appears
in-game once a minimum player count is reached. Below that threshold,
players see personal best only. This protects early-stage games
from looking empty while preserving the full feature for scale.

Default activation threshold: **50 unique players who have each
submitted at least one score.** Configurable per game.

---

## Step 1: Database — Player Accounts + Leaderboard Tables

Add to Prisma schema:

```prisma
/**
 * PlayerAccount — lightweight game-side account.
 * Separate from the designer's platform account (User model).
 * A player account is created when someone first plays a game
 * and signs in with Google or Apple.
 */
model PlayerAccount {
  id              String   @id @default(cuid())
  projectId       String                        // Which game this account is for
  externalId      String                        // Google/Apple user ID
  provider        String                        // "google" | "apple" | "guest"
  displayName     String   @default("Player")
  avatarUrl       String?
  createdAt       DateTime @default(now())
  lastSeenAt      DateTime @updatedAt

  scores          LeaderboardEntry[]
  saveData        PlayerSaveData?

  @@unique([projectId, externalId, provider])
  @@index([projectId])
}

/**
 * PlayerSaveData — stores progress synced across devices.
 * Replaces localStorage for cross-device continuity.
 * localStorage is still used as a local cache for offline play.
 */
model PlayerSaveData {
  id              String   @id @default(cuid())
  playerId        String   @unique
  player          PlayerAccount @relation(fields: [playerId], references: [id], onDelete: Cascade)
  projectId       String

  levelsCompleted Int[]    @default([])         // Level IDs completed
  levelStars      Json     @default("{}")       // { "1": 3, "2": 2, ... }
  totalScore      Int      @default(0)
  totalPlayTime   Int      @default(0)          // seconds
  coinsCollected  Int      @default(0)
  customData      Json     @default("{}")       // Game-specific extra data

  updatedAt       DateTime @updatedAt

  @@index([projectId])
}

/**
 * LeaderboardEntry — one score submission per player per scope.
 * Scope allows different leaderboards (all-time, weekly, level-specific).
 */
model LeaderboardEntry {
  id          String   @id @default(cuid())
  projectId   String
  playerId    String
  player      PlayerAccount @relation(fields: [playerId], references: [id], onDelete: Cascade)

  scope       String   @default("global")      // "global" | "weekly" | "level-{N}"
  score       Int
  metadata    Json     @default("{}")           // { timeMs, levelId, acornsCollected, ... }
  submittedAt DateTime @default(now())

  // We keep the personal best only — one row per player per scope
  @@unique([projectId, playerId, scope])
  @@index([projectId, scope, score(sort: Desc)])
  @@index([projectId, submittedAt])
}

/**
 * LeaderboardConfig — per-game settings for the leaderboard system.
 * Created with sensible defaults when a game first activates leaderboards.
 */
model LeaderboardConfig {
  id                   String  @id @default(cuid())
  projectId            String  @unique
  activationThreshold  Int     @default(50)     // Min unique players before showing leaderboard
  isActive             Boolean @default(false)  // Auto-set when threshold is crossed
  weeklyResetEnabled   Boolean @default(true)   // Reset weekly leaderboard every Monday
  maxEntriesShown      Int     @default(100)
  showNearbyRanks      Int     @default(5)      // Show N ranks above and below player

  @@index([projectId])
}
```

Run: `npx prisma migrate dev --name add-leaderboards`

---

## Step 2: Backend API — Leaderboard Endpoints

Write `apps/api/src/routes/leaderboard.routes.ts`:

```typescript
import { Router } from "express";
import { prisma } from "../../../packages/database/src";

const router = Router();

/**
 * POST /leaderboard/:projectId/auth
 * Authenticates a player using their Google or Apple ID token.
 * Creates an account if first time. Returns a session token.
 * Called by the game after the player signs in natively.
 */
router.post("/:projectId/auth", async (req, res) => {
  try {
    const { provider, token, displayName, avatarUrl } = req.body;

    // Verify the token with Google/Apple (simplified here — use their SDKs)
    const externalId = await verifyProviderToken(provider, token);
    if (!externalId) return res.status(401).json({ error: "Invalid token" });

    // Upsert the player account
    const player = await prisma.playerAccount.upsert({
      where: {
        projectId_externalId_provider: {
          projectId: req.params.projectId,
          externalId,
          provider,
        }
      },
      create: {
        projectId: req.params.projectId,
        externalId,
        provider,
        displayName: displayName ?? "Player",
        avatarUrl,
      },
      update: {
        displayName: displayName ?? undefined,
        avatarUrl: avatarUrl ?? undefined,
        lastSeenAt: new Date(),
      }
    });

    // Simple session token — in production, use JWT
    const sessionToken = Buffer.from(`${player.id}:${Date.now()}`).toString("base64");

    res.json({ playerId: player.id, sessionToken, displayName: player.displayName });
  } catch (err) {
    res.status(500).json({ error: "Auth failed" });
  }
});

/**
 * POST /leaderboard/:projectId/score
 * Submits a score for the authenticated player.
 * Validates the score is achievable before accepting it.
 * Updates personal best only (one row per player per scope).
 */
router.post("/:projectId/score", async (req, res) => {
  try {
    const { playerId, score, scope = "global", metadata = {} } = req.body;
    const sessionToken = req.headers["x-player-session"] as string;

    // Verify session token belongs to this player
    if (!verifySession(sessionToken, playerId)) {
      return res.status(401).json({ error: "Invalid session" });
    }

    // Validate score is achievable (anti-cheat)
    const validation = await validateScore(req.params.projectId, score, metadata);
    if (!validation.valid) {
      console.warn(`Rejected score ${score} for player ${playerId}: ${validation.reason}`);
      return res.status(400).json({ error: "Score rejected", reason: validation.reason });
    }

    // Update only if this beats the player's existing best for this scope
    const existing = await prisma.leaderboardEntry.findUnique({
      where: {
        projectId_playerId_scope: {
          projectId: req.params.projectId,
          playerId,
          scope,
        }
      }
    });

    if (!existing || score > existing.score) {
      await prisma.leaderboardEntry.upsert({
        where: {
          projectId_playerId_scope: {
            projectId: req.params.projectId,
            playerId,
            scope,
          }
        },
        create: { projectId: req.params.projectId, playerId, scope, score, metadata },
        update: { score, metadata, submittedAt: new Date() },
      });
    }

    // Check if leaderboard should now be activated
    await checkActivationThreshold(req.params.projectId);

    res.json({ accepted: true, isPersonalBest: !existing || score > existing.score });
  } catch (err) {
    res.status(500).json({ error: "Score submission failed" });
  }
});

/**
 * GET /leaderboard/:projectId/board
 * Returns the leaderboard for the given scope.
 * If leaderboard is not yet active (below threshold), returns null.
 * Includes the requesting player's rank if playerId is provided.
 */
router.get("/:projectId/board", async (req, res) => {
  try {
    const { scope = "global", playerId } = req.query as Record<string, string>;

    // Check if leaderboard is active
    const config = await prisma.leaderboardConfig.findUnique({
      where: { projectId: req.params.projectId }
    });

    if (!config?.isActive) {
      // Return player's personal best only — no global board yet
      if (playerId) {
        const personal = await prisma.leaderboardEntry.findUnique({
          where: {
            projectId_playerId_scope: {
              projectId: req.params.projectId,
              playerId,
              scope,
            }
          }
        });
        return res.json({
          active: false,
          personalBest: personal?.score ?? null,
          message: "Leaderboard activates soon — keep playing!",
        });
      }
      return res.json({ active: false });
    }

    // Fetch top entries
    const topEntries = await prisma.leaderboardEntry.findMany({
      where: { projectId: req.params.projectId, scope },
      orderBy: { score: "desc" },
      take: config.maxEntriesShown,
      include: {
        player: {
          select: { displayName: true, avatarUrl: true }
        }
      }
    });

    // Add rank numbers
    const board = topEntries.map((entry, i) => ({
      rank: i + 1,
      playerId: entry.playerId,
      displayName: entry.player.displayName,
      avatarUrl: entry.player.avatarUrl,
      score: entry.score,
      submittedAt: entry.submittedAt,
      isCurrentPlayer: entry.playerId === playerId,
    }));

    // If current player isn't in top N, find their actual rank
    let playerRank = null;
    if (playerId && !board.some(e => e.playerId === playerId)) {
      const higherScores = await prisma.leaderboardEntry.count({
        where: {
          projectId: req.params.projectId,
          scope,
          score: { gt: board[board.length - 1]?.score ?? 0 }
        }
      });
      const playerEntry = await prisma.leaderboardEntry.findUnique({
        where: {
          projectId_playerId_scope: {
            projectId: req.params.projectId,
            playerId,
            scope,
          }
        }
      });
      if (playerEntry) {
        playerRank = {
          rank: higherScores + 1,
          score: playerEntry.score,
        };
      }
    }

    res.setHeader("Cache-Control", "public, max-age=60"); // Cache for 1 minute
    res.json({ active: true, board, playerRank });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch leaderboard" });
  }
});

/**
 * GET /leaderboard/:projectId/save
 * Returns the player's saved progress across devices.
 */
router.get("/:projectId/save", async (req, res) => {
  try {
    const { playerId } = req.query as { playerId: string };
    const sessionToken = req.headers["x-player-session"] as string;
    if (!verifySession(sessionToken, playerId)) {
      return res.status(401).json({ error: "Invalid session" });
    }

    const save = await prisma.playerSaveData.findUnique({
      where: { playerId }
    });

    res.json({ save: save ?? null });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch save data" });
  }
});

/**
 * PUT /leaderboard/:projectId/save
 * Upserts the player's save data.
 * Game should call this after every level completion.
 */
router.put("/:projectId/save", async (req, res) => {
  try {
    const { playerId, saveData } = req.body;
    const sessionToken = req.headers["x-player-session"] as string;
    if (!verifySession(sessionToken, playerId)) {
      return res.status(401).json({ error: "Invalid session" });
    }

    const saved = await prisma.playerSaveData.upsert({
      where: { playerId },
      create: { playerId, projectId: req.params.projectId, ...saveData },
      update: saveData,
    });

    res.json({ saved: true, updatedAt: saved.updatedAt });
  } catch (err) {
    res.status(500).json({ error: "Failed to save progress" });
  }
});

// ── HELPER FUNCTIONS ────────────────────────────────────────────────────

async function verifyProviderToken(provider: string, token: string): Promise<string | null> {
  // In production: verify with Google's tokeninfo endpoint or Apple's auth API
  // Simplified stub — replace with real verification
  if (!token) return null;
  return token.split(".")[0]; // Stub: real impl uses Google/Apple SDK
}

function verifySession(token: string, playerId: string): boolean {
  // In production: use JWT verification
  // Simplified stub
  try {
    const decoded = Buffer.from(token, "base64").toString();
    return decoded.startsWith(playerId);
  } catch { return false; }
}

async function validateScore(
  projectId: string,
  score: number,
  metadata: Record<string, unknown>
): Promise<{ valid: boolean; reason?: string }> {
  // Basic anti-cheat: score must be non-negative and not astronomically high
  if (score < 0) return { valid: false, reason: "Negative score" };

  // Fetch the game's scoring config to determine theoretical max
  const content = await prisma.liveContent.findFirst({
    where: { projectId, isActive: true },
    select: { config: true, levels: true }
  });

  if (content?.config) {
    const config = content.config as any;
    const maxPerLevel = (config.scoring?.timeBonusMax ?? 500) +
      (config.scoring?.collectiblePoints?.gem ?? 50) * 20 +
      (config.scoring?.collectiblePoints?.acorn ?? 10) * 50;
    const levelCount = Array.isArray(content.levels) ? content.levels.length : 100;
    const theoreticalMax = maxPerLevel * levelCount * 10; // generous buffer

    if (score > theoreticalMax) {
      return { valid: false, reason: `Score ${score} exceeds theoretical maximum` };
    }
  }

  return { valid: true };
}

async function checkActivationThreshold(projectId: string): Promise<void> {
  const config = await prisma.leaderboardConfig.findUnique({
    where: { projectId }
  });

  if (config?.isActive) return; // Already active

  // Count unique players with at least one submission
  const uniquePlayers = await prisma.leaderboardEntry.groupBy({
    by: ["playerId"],
    where: { projectId },
  });

  const threshold = config?.activationThreshold ?? 50;

  if (uniquePlayers.length >= threshold) {
    await prisma.leaderboardConfig.upsert({
      where: { projectId },
      create: { projectId, isActive: true },
      update: { isActive: true },
    });
    console.log(`Leaderboard activated for project ${projectId} at ${uniquePlayers.length} players`);
  }
}

export { router as leaderboardRouter };
```

Register in `apps/api/src/index.ts`:
```typescript
import { leaderboardRouter } from "./routes/leaderboard.routes";
app.use("/leaderboard", leaderboardRouter);
```

---

## Step 3: Game Engine — PlayerSession + SaveManager Update

Write `projects/{project-id}/game/src/engine/PlayerSession.ts`:

```typescript
const API = import.meta.env.VITE_CONTENT_API_URL;
const SESSION_KEY = "forge_player_session";
const PLAYER_KEY = "forge_player_id";

export interface PlayerSession {
  playerId: string;
  sessionToken: string;
  displayName: string;
  isGuest: boolean;
}

/**
 * Manages the player's identity and session.
 * Supports Google Sign-In, Apple Sign-In, and Guest mode.
 * Guest mode uses localStorage only — no cross-device sync.
 */
export class PlayerSessionManager {
  private session: PlayerSession | null = null;
  private projectId: string;

  constructor(projectId: string) {
    this.projectId = projectId;
    this.restoreSession();
  }

  /** Restore session from localStorage if it exists */
  private restoreSession(): void {
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      if (stored) this.session = JSON.parse(stored);
    } catch { /* ignore */ }
  }

  /** Sign in with Google (requires Capacitor Google Auth plugin) */
  async signInWithGoogle(): Promise<PlayerSession> {
    const { GoogleAuth } = await import("@codetrix-studio/capacitor-google-auth");
    const user = await GoogleAuth.signIn();

    const { data } = await this.authWithPlatform(
      "google",
      user.authentication.idToken,
      user.name ?? "Player",
      user.imageUrl ?? undefined
    );

    return this.storeSession({ ...data, isGuest: false });
  }

  /** Continue as guest — no cross-device sync */
  async continueAsGuest(): Promise<PlayerSession> {
    const guestId = localStorage.getItem(PLAYER_KEY) ?? crypto.randomUUID();
    localStorage.setItem(PLAYER_KEY, guestId);

    const session: PlayerSession = {
      playerId: `guest_${guestId}`,
      sessionToken: Buffer.from(`guest_${guestId}:${Date.now()}`).toString("base64"),
      displayName: "Guest",
      isGuest: true,
    };

    return this.storeSession(session);
  }

  private async authWithPlatform(
    provider: string,
    token: string,
    displayName: string,
    avatarUrl?: string
  ): Promise<any> {
    const response = await fetch(`${API}/leaderboard/${this.projectId}/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, token, displayName, avatarUrl }),
    });
    return response.json();
  }

  private storeSession(session: PlayerSession): PlayerSession {
    this.session = session;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  get current(): PlayerSession | null { return this.session; }
  get isSignedIn(): boolean { return !!this.session && !this.session.isGuest; }

  /** Submit a score to the leaderboard */
  async submitScore(score: number, metadata: Record<string, unknown> = {}): Promise<void> {
    if (!this.session || this.session.isGuest) return; // Guests don't submit
    try {
      await fetch(`${API}/leaderboard/${this.projectId}/score`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-player-session": this.session.sessionToken,
        },
        body: JSON.stringify({
          playerId: this.session.playerId,
          score,
          metadata,
        }),
      });
    } catch { /* Non-blocking — score submission failure doesn't break game */ }
  }

  /** Sync save data to server */
  async syncSave(saveData: Record<string, unknown>): Promise<void> {
    if (!this.session || this.session.isGuest) return;
    try {
      await fetch(`${API}/leaderboard/${this.projectId}/save`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-player-session": this.session.sessionToken,
        },
        body: JSON.stringify({ playerId: this.session.playerId, saveData }),
      });
    } catch { /* Non-blocking */ }
  }

  /** Load save data from server (called on login) */
  async loadServerSave(): Promise<Record<string, unknown> | null> {
    if (!this.session || this.session.isGuest) return null;
    try {
      const response = await fetch(
        `${API}/leaderboard/${this.projectId}/save?playerId=${this.session.playerId}`,
        { headers: { "x-player-session": this.session.sessionToken } }
      );
      const { save } = await response.json();
      return save;
    } catch { return null; }
  }
}
```

---

## Step 4: In-Game Leaderboard Scene

Write `projects/{project-id}/game/src/scenes/LeaderboardScene.ts`:

```typescript
import type { PlayerSession } from "../engine/PlayerSession";

const API = import.meta.env.VITE_CONTENT_API_URL;

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  score: number;
  isCurrentPlayer: boolean;
}

/**
 * In-game leaderboard screen.
 * Shows "Top Players" when leaderboard is active (50+ players).
 * Shows "Personal Best" with encouraging message when below threshold.
 */
export class LeaderboardScene implements Scene {
  private entries: LeaderboardEntry[] = [];
  private playerRank: { rank: number; score: number } | null = null;
  private isActive: boolean = false;
  private personalBest: number | null = null;
  private isLoading: boolean = true;
  private projectId: string;
  private session: PlayerSession | null;

  constructor(projectId: string, session: PlayerSession | null) {
    this.projectId = projectId;
    this.session = session;
  }

  async init(): Promise<void> {
    try {
      const params = new URLSearchParams({ scope: "global" });
      if (this.session?.playerId) params.set("playerId", this.session.playerId);

      const response = await fetch(
        `${API}/leaderboard/${this.projectId}/board?${params}`,
      );
      const data = await response.json();

      this.isActive = data.active;
      if (data.active) {
        this.entries = data.board;
        this.playerRank = data.playerRank;
      } else {
        this.personalBest = data.personalBest;
      }
    } catch {
      this.isActive = false;
    } finally {
      this.isLoading = false;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Background
    ctx.fillStyle = "#0f1923";
    ctx.fillRect(0, 0, 540, 960);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText("🏆 Leaderboard", 270, 80);

    if (this.isLoading) {
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.font = "16px Arial";
      ctx.fillText("Loading...", 270, 480);
      return;
    }

    if (!this.isActive) {
      // Below threshold — show personal best and encourage play
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.font = "15px Arial";
      ctx.fillText("Leaderboard opens soon!", 270, 200);
      ctx.fillText("Keep playing to unlock it.", 270, 228);

      if (this.personalBest !== null) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "bold 48px Arial";
        ctx.fillText(this.personalBest.toLocaleString(), 270, 400);
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.font = "14px Arial";
        ctx.fillText("Your personal best", 270, 430);
      }
      return;
    }

    // Active leaderboard
    const startY = 140;
    const rowH = 60;

    for (let i = 0; i < Math.min(this.entries.length, 10); i++) {
      const entry = this.entries[i];
      const y = startY + i * rowH;
      const isMe = entry.isCurrentPlayer;

      // Row background
      ctx.fillStyle = isMe ? "rgba(255,92,53,0.2)" : "rgba(255,255,255,0.04)";
      ctx.beginPath();
      ctx.roundRect(20, y, 500, 50, 8);
      ctx.fill();

      // Rank
      ctx.fillStyle = entry.rank <= 3 ? ["#FFD700","#C0C0C0","#CD7F32"][entry.rank - 1] : "rgba(255,255,255,0.3)";
      ctx.font = `bold 18px Arial`;
      ctx.textAlign = "left";
      ctx.fillText(`#${entry.rank}`, 36, y + 32);

      // Name
      ctx.fillStyle = isMe ? "#ff8c6b" : "#ffffff";
      ctx.font = `${isMe ? "bold " : ""}15px Arial`;
      ctx.fillText(entry.displayName, 80, y + 32);

      // Score
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 16px Arial";
      ctx.textAlign = "right";
      ctx.fillText(entry.score.toLocaleString(), 505, y + 32);
    }

    // Player's rank if outside top 10
    if (this.playerRank && !this.entries.some(e => e.isCurrentPlayer)) {
      const y = startY + 10 * rowH + 20;
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.font = "13px Arial";
      ctx.textAlign = "center";
      ctx.fillText("...", 270, y);
      ctx.fillStyle = "rgba(255,92,53,0.2)";
      ctx.beginPath();
      ctx.roundRect(20, y + 16, 500, 50, 8);
      ctx.fill();
      ctx.fillStyle = "#ff8c6b";
      ctx.font = "bold 15px Arial";
      ctx.textAlign = "left";
      ctx.fillText(`#${this.playerRank.rank}  You`, 36, y + 48);
      ctx.fillStyle = "#fbbf24";
      ctx.textAlign = "right";
      ctx.fillText(this.playerRank.score.toLocaleString(), 505, y + 48);
    }
  }

  update(_dt: number): void {}
  async destroy(): Promise<void> {}
}
```

---

## Step 5: Platform Dashboard — Leaderboard Settings

Add to the platform UI settings for each game:

```tsx
export function LeaderboardSettings({ projectId }: { projectId: string }) {
  const [config, setConfig] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      api.get(`/leaderboard/${projectId}/config`),
      api.get(`/leaderboard/${projectId}/stats`),
    ]).then(([c, s]) => { setConfig(c.data); setStats(s.data); });
  }, [projectId]);

  if (!config) return null;

  const progress = stats
    ? Math.min(100, (stats.uniquePlayers / config.activationThreshold) * 100)
    : 0;

  return (
    <div className="p-4 space-y-4">
      <h3 className="font-semibold text-sm">Leaderboard</h3>

      {config.isActive ? (
        <div className="bg-green-950 border border-green-800 rounded-xl p-3 text-sm text-green-300">
          ✓ Active — {stats?.uniquePlayers ?? 0} players on the board
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-gray-400">
            <span>Activates at {config.activationThreshold} players</span>
            <span>{stats?.uniquePlayers ?? 0} / {config.activationThreshold}</span>
          </div>
          <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-orange-500 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-gray-500">
            Leaderboard is hidden until enough players have submitted scores.
            This prevents it from looking empty.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-400">Activation threshold</span>
        <input
          type="number"
          value={config.activationThreshold}
          min={10} max={1000}
          className="w-20 bg-gray-900 border border-gray-700 rounded px-2 py-1
                     text-sm text-right font-mono outline-none"
          onChange={e => setConfig((c: any) => ({
            ...c, activationThreshold: parseInt(e.target.value)
          }))}
        />
      </div>
    </div>
  );
}
```

---

## Step 6: Write Completion Status

Write `leaderboard-agent-complete.json`:

```json
{
  "agent": "leaderboard-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tablesAdded": ["PlayerAccount", "PlayerSaveData", "LeaderboardEntry", "LeaderboardConfig"],
  "endpointsAdded": [
    "POST /leaderboard/:projectId/auth",
    "POST /leaderboard/:projectId/score",
    "GET  /leaderboard/:projectId/board",
    "GET  /leaderboard/:projectId/save",
    "PUT  /leaderboard/:projectId/save"
  ],
  "filesCreated": [
    "projects/{project-id}/game/src/engine/PlayerSession.ts",
    "projects/{project-id}/game/src/scenes/LeaderboardScene.ts"
  ],
  "activationThreshold": 50,
  "crossDevice": "Scores and save data sync across devices when player is signed in",
  "guestMode": "Guests play with localStorage only — prompted to sign in after first game completion",
  "antiCheat": "Server validates scores against theoretical maximum before accepting"
}
```
