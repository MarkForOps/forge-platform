# AGENT SPEC: Post-Release Content Updates (Live Content System)
**Agent Name:** live-content-agent
**Reads:** This file + `gdd.json` + existing game source at `projects/{project-id}/game/src/`
**Writes:** Server-driven content layer across backend API, game engine, and platform UI
**Depends On:** 09-backend-api.md, 10-database.md, 03-game-engine.md all complete
**Critical Context:** This changes how level data and assets are loaded — from compiled-in
to fetched at runtime. Apply this AFTER the first working build is confirmed.

---

## Why This Matters

Without this spec, every content change (new level, new sprite, balance tweak) requires:
1. Rebuilding the game binary
2. Submitting to App Store / Play Store
3. Waiting 24–72 hours for review
4. Players manually updating the app

With this spec, content changes are:
1. Designer edits in the platform (level editor, asset upload)
2. Saves to server
3. Players get it on next launch — zero store involvement

This is how every successful live mobile game operates.

---

## What Becomes Server-Driven vs What Stays Compiled

### Stays compiled into the binary (requires store submission to change):
- Capacitor wrapper and native SDK integrations (AppLovin, RevenueCat)
- Core game engine code (physics, rendering, input)
- App permissions and entitlements
- The content-fetching logic itself (the code that calls the API)

### Becomes server-driven (updates without store submission):
- Level data (tile maps, entity positions, settings)
- Asset URLs (sprites, backgrounds, audio files)
- Game configuration (physics constants, scoring rules, ad placement)
- Store metadata copy (handled separately through store consoles)

---

## Step 1: Database — Content Tables

Add to Prisma schema (`packages/database/prisma/schema.prisma`):

```prisma
/**
 * LiveContent stores all updateable game content per project.
 * The game fetches this on launch and caches locally.
 * Designers push updates through the platform — no rebuild required.
 */
model LiveContent {
  id          String   @id @default(cuid())
  projectId   String
  version     Int      @default(1)    // Increment on every publish
  publishedAt DateTime @default(now())
  publishedBy String                   // userId of designer

  // Content payloads stored as JSON blobs
  levels      Json     // Array of level objects (replaces src/data/levels.ts)
  config      Json     // Game config (physics, scoring, ad placements)
  assetManifest Json   // Asset URL map (keys → S3 URLs)
  strings     Json     // All in-game text (titles, descriptions, tutorial text)

  isActive    Boolean  @default(true)

  @@index([projectId, isActive])
  @@index([projectId, version])
}

/**
 * ContentDraft lets designers work on the next update
 * without affecting the live version.
 */
model ContentDraft {
  id          String   @id @default(cuid())
  projectId   String   @unique        // One active draft per project
  levels      Json
  config      Json
  assetManifest Json
  strings     Json
  lastEditedAt DateTime @updatedAt
  lastEditedBy String

  @@index([projectId])
}
```

Run: `npx prisma migrate dev --name add-live-content`

---

## Step 2: Backend API — Content Endpoints

Add `apps/api/src/routes/content.routes.ts`:

```typescript
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../../../packages/database/src";

const router = Router();

/**
 * GET /content/:projectId
 * Called by the GAME on launch to fetch current content.
 * Public endpoint — no auth required (the game has no user session).
 * Returns the active live content or a 404 if not yet published.
 *
 * Response is aggressively cached — CDN caches for 5 minutes,
 * client caches indefinitely until version changes.
 */
router.get("/:projectId", async (req, res) => {
  try {
    const content = await prisma.liveContent.findFirst({
      where: { projectId: req.params.projectId, isActive: true },
      orderBy: { version: "desc" },
      select: {
        version: true,
        publishedAt: true,
        levels: true,
        config: true,
        assetManifest: true,
        strings: true,
      }
    });

    if (!content) {
      return res.status(404).json({ error: "Content not published yet" });
    }

    // Cache headers — CDN caches for 5 min, client caches with revalidation
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
    res.setHeader("ETag", `"${content.version}"`);

    // If client has this version already, skip the payload
    if (req.headers["if-none-match"] === `"${content.version}"`) {
      return res.status(304).end();
    }

    res.json(content);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch content" });
  }
});

/**
 * GET /content/:projectId/draft
 * Returns the current draft for the designer to edit in the platform.
 * Requires auth — only the project owner can access.
 */
router.get("/:projectId/draft", requireAuth, async (req, res, next) => {
  try {
    const draft = await prisma.contentDraft.findUnique({
      where: { projectId: req.params.projectId }
    });
    res.json({ draft: draft ?? null });
  } catch (err) { next(err); }
});

/**
 * PUT /content/:projectId/draft
 * Saves the current state of the level editor, config, etc.
 * Auto-saves frequently — does NOT affect live players.
 */
router.put("/:projectId/draft", requireAuth, async (req, res, next) => {
  try {
    const { levels, config, assetManifest, strings } = req.body;
    const draft = await prisma.contentDraft.upsert({
      where: { projectId: req.params.projectId },
      create: {
        projectId: req.params.projectId,
        levels: levels ?? [],
        config: config ?? {},
        assetManifest: assetManifest ?? {},
        strings: strings ?? {},
        lastEditedBy: req.userId!,
      },
      update: {
        levels: levels ?? undefined,
        config: config ?? undefined,
        assetManifest: assetManifest ?? undefined,
        strings: strings ?? undefined,
        lastEditedBy: req.userId!,
      }
    });
    res.json({ draft });
  } catch (err) { next(err); }
});

/**
 * POST /content/:projectId/publish
 * Promotes the current draft to live.
 * Players on next launch will receive this version.
 * Previous live version is archived (not deleted — allows rollback).
 */
router.post("/:projectId/publish", requireAuth, async (req, res, next) => {
  try {
    const draft = await prisma.contentDraft.findUnique({
      where: { projectId: req.params.projectId }
    });
    if (!draft) {
      return res.status(400).json({ error: "No draft to publish" });
    }

    // Get current version number
    const current = await prisma.liveContent.findFirst({
      where: { projectId: req.params.projectId, isActive: true },
      orderBy: { version: "desc" }
    });
    const nextVersion = (current?.version ?? 0) + 1;

    // Archive the current live version
    if (current) {
      await prisma.liveContent.update({
        where: { id: current.id },
        data: { isActive: false }
      });
    }

    // Publish the draft as the new live version
    const published = await prisma.liveContent.create({
      data: {
        projectId: req.params.projectId,
        version: nextVersion,
        publishedBy: req.userId!,
        levels: draft.levels,
        config: draft.config,
        assetManifest: draft.assetManifest,
        strings: draft.strings,
        isActive: true,
      }
    });

    res.json({
      version: published.version,
      publishedAt: published.publishedAt,
      message: "Content is now live. Players will receive it on next launch."
    });
  } catch (err) { next(err); }
});

/**
 * POST /content/:projectId/rollback
 * Restores a previous version as the live version.
 * Use if a published update causes problems.
 */
router.post("/:projectId/rollback", requireAuth, async (req, res, next) => {
  try {
    const { targetVersion } = req.body;
    const target = await prisma.liveContent.findFirst({
      where: { projectId: req.params.projectId, version: targetVersion }
    });
    if (!target) {
      return res.status(404).json({ error: "Version not found" });
    }

    // Deactivate current live
    await prisma.liveContent.updateMany({
      where: { projectId: req.params.projectId, isActive: true },
      data: { isActive: false }
    });

    // Re-publish the target version as a new entry
    const current = await prisma.liveContent.findFirst({
      where: { projectId: req.params.projectId },
      orderBy: { version: "desc" }
    });
    await prisma.liveContent.create({
      data: {
        ...target,
        id: undefined,
        version: (current?.version ?? 0) + 1,
        publishedBy: req.userId!,
        publishedAt: new Date(),
        isActive: true,
      }
    });

    res.json({ message: `Rolled back to version ${targetVersion}` });
  } catch (err) { next(err); }
});

export { router as contentRouter };
```

Register in `apps/api/src/index.ts`:
```typescript
import { contentRouter } from "./routes/content.routes";
app.use("/content", contentRouter);
```

---

## Step 3: Game Engine — ContentLoader

Replace the static import pattern in the game with a dynamic fetch.

Write `projects/{project-id}/game/src/engine/ContentLoader.ts`:

```typescript
import type { PlatformerLevel } from "../data/tilemap.types";

const CONTENT_API = process.env.VITE_CONTENT_API_URL ?? "https://api.yourplatform.com";
const CACHE_KEY = "forge_content_v";

export interface LiveContent {
  version: number;
  publishedAt: string;
  levels: PlatformerLevel[];
  config: GameConfig;
  assetManifest: Record<string, string>;  // key → S3 URL
  strings: Record<string, string>;         // key → display text
}

export interface GameConfig {
  physics: {
    gravity: number;
    jumpForce: number;
    moveSpeed: number;
    terminalVelocity: number;
  };
  scoring: {
    collectiblePoints: Record<string, number>;
    timeBonusEnabled: boolean;
    timeBonusMax: number;
    comboEnabled: boolean;
    comboThreshold: number;
    comboMultiplier: number;
    starThresholds: { "3": number; "2": number };
  };
  ads: {
    interstitialFrequency: number;
    rewardedAdPlacements: string[];
  };
}

/**
 * Loads live content from the platform API.
 * Falls back to cached content if offline.
 * Falls back to bundled fallback content if no cache exists.
 *
 * Call once at app startup in BootScene.
 */
export class ContentLoader {
  private projectId: string;
  private content: LiveContent | null = null;

  constructor(projectId: string) {
    this.projectId = projectId;
  }

  async load(): Promise<LiveContent> {
    // 1. Try to fetch fresh content from server
    try {
      const cached = this.getCache();
      const headers: HeadersInit = {};
      if (cached) {
        headers["If-None-Match"] = `"${cached.version}"`;
      }

      const response = await fetch(
        `${CONTENT_API}/content/${this.projectId}`,
        { headers, signal: AbortSignal.timeout(5000) }  // 5s timeout
      );

      if (response.status === 304 && cached) {
        // Server confirms our cache is current
        this.content = cached;
        return cached;
      }

      if (response.ok) {
        const fresh: LiveContent = await response.json();
        this.setCache(fresh);
        this.content = fresh;
        return fresh;
      }
    } catch (err) {
      console.warn("ContentLoader: fetch failed, using cache", err);
    }

    // 2. Fall back to cached content
    const cached = this.getCache();
    if (cached) {
      this.content = cached;
      return cached;
    }

    // 3. Fall back to bundled content (the compiled-in version)
    // This runs only on first ever launch with no network
    const bundled = await this.loadBundledContent();
    this.content = bundled;
    return bundled;
  }

  /**
   * Loads bundled fallback content.
   * This is the content compiled into the binary at build time.
   * Used only when server is unreachable AND no cache exists.
   */
  private async loadBundledContent(): Promise<LiveContent> {
    const { PLATFORMER_LEVELS } = await import("../data/levels");
    const scoringConfig = await import("../data/scoring-config.json");
    const { PHYSICS } = await import("../mechanics/platformer/physics.constants");

    return {
      version: 0,
      publishedAt: new Date().toISOString(),
      levels: PLATFORMER_LEVELS,
      config: {
        physics: {
          gravity: PHYSICS.GRAVITY,
          jumpForce: PHYSICS.JUMP_FORCE,
          moveSpeed: PHYSICS.MOVE_SPEED,
          terminalVelocity: PHYSICS.TERMINAL_VELOCITY,
        },
        scoring: scoringConfig as any,
        ads: {
          interstitialFrequency: 3,
          rewardedAdPlacements: ["level-fail", "level-complete"],
        }
      },
      assetManifest: {},  // Falls back to bundled assets in public/assets/
      strings: {},
    };
  }

  private getCache(): LiveContent | null {
    try {
      const raw = localStorage.getItem(CACHE_KEY + this.projectId);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  private setCache(content: LiveContent): void {
    try {
      localStorage.setItem(CACHE_KEY + this.projectId, JSON.stringify(content));
    } catch { /* Storage full — ignore */ }
  }

  get levels(): PlatformerLevel[] {
    return this.content?.levels ?? [];
  }

  get config(): GameConfig | null {
    return this.content?.config ?? null;
  }

  /** Resolve an asset key to its URL.
   * Falls back to local path if not in manifest. */
  resolveAsset(key: string): string {
    const url = this.content?.assetManifest[key];
    return url ?? `assets/sprites/${key}.png`;
  }

  getString(key: string, fallback: string): string {
    return this.content?.strings[key] ?? fallback;
  }
}
```

---

## Step 4: Update BootScene to Use ContentLoader

Modify `projects/{project-id}/game/src/scenes/BootScene.ts`:

```typescript
import { ContentLoader } from "../engine/ContentLoader";

export class BootScene implements Scene {
  private loader: ContentLoader;
  private progress: number = 0;
  private statusText: string = "Loading...";

  constructor() {
    // Project ID is injected at build time from environment
    this.loader = new ContentLoader(import.meta.env.VITE_PROJECT_ID);
  }

  async init(): Promise<void> {
    // Phase 1: Fetch live content from server (levels, config, asset manifest)
    this.statusText = "Checking for updates...";
    this.progress = 0.1;
    const content = await this.loader.load();
    this.progress = 0.4;

    // Phase 2: Preload all assets referenced in the manifest
    this.statusText = "Loading art...";
    const assetKeys = Object.keys(content.assetManifest);
    for (let i = 0; i < assetKeys.length; i++) {
      const key = assetKeys[i];
      const url = this.loader.resolveAsset(key);
      await this.preloadImage(key, url);
      this.progress = 0.4 + (i / assetKeys.length) * 0.4;
    }

    // Phase 3: Preload audio
    this.statusText = "Loading audio...";
    this.progress = 0.9;
    await this.preloadAudio(content);

    // Phase 4: Apply config to engine systems
    this.statusText = "Starting...";
    if (content.config) {
      this.applyConfig(content.config);
    }

    this.progress = 1.0;

    // Transition to menu after brief hold
    await new Promise(resolve => setTimeout(resolve, 400));
    SceneManager.load(new MenuScene(this.loader));
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Full branded loading screen — NOT just a progress bar
    // Background: game world glimpse (forest, sky, ground)
    ctx.fillStyle = "#1a3a5c";
    ctx.fillRect(0, 0, 540, 960);

    // Game logo / title
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 42px Arial";
    ctx.textAlign = "center";
    ctx.fillText(this.loader.getString("gameTitle", "Fox Forest Run"), 270, 320);

    // Animated character idle (if asset loaded)
    const playerImg = AssetCache.get("player-idle");
    if (playerImg) {
      const bobY = Math.sin(Date.now() / 400) * 6;
      ctx.drawImage(playerImg, 270 - 40, 380 + bobY, 80, 90);
    }

    // Status text
    ctx.font = "16px Arial";
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(this.statusText, 270, 560);

    // Progress bar
    const barW = 260, barH = 6, barX = 140, barY = 580;
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 3);
    ctx.fill();

    ctx.fillStyle = "#ff5c35";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * this.progress, barH, 3);
    ctx.fill();

    // Tip text (rotates every 3 seconds)
    const tips = [
      this.loader.getString("tip1", "Collect acorns for bonus points!"),
      this.loader.getString("tip2", "Time bonuses reward fast finishers."),
      this.loader.getString("tip3", "Watch for owls in later levels."),
    ];
    const tip = tips[Math.floor(Date.now() / 3000) % tips.length];
    ctx.font = "13px Arial";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText(`Tip: ${tip}`, 270, 620);
  }
}
```

---

## Step 5: Platform UI — Publish Content Button

Add to the studio editor's topbar (in `apps/web/src/pages/Studio.tsx`):

```tsx
/**
 * The designer's publish flow.
 * Draft saves happen automatically every 30 seconds.
 * Publish is an explicit action — it goes live immediately.
 */
export function PublishContentButton({ projectId }: { projectId: string }) {
  const [status, setStatus] = useState<"idle" | "saving" | "publishing" | "done">("idle");
  const [liveVersion, setLiveVersion] = useState<number | null>(null);

  async function handlePublish() {
    setStatus("publishing");
    try {
      const { data } = await api.post(`/content/${projectId}/publish`);
      setLiveVersion(data.version);
      setStatus("done");
      setTimeout(() => setStatus("idle"), 3000);
    } catch {
      setStatus("idle");
      alert("Publish failed — check your connection and try again.");
    }
  }

  return (
    <div className="flex items-center gap-3">
      {liveVersion && (
        <span className="text-xs text-gray-400">
          Live: v{liveVersion}
        </span>
      )}
      <button
        onClick={handlePublish}
        disabled={status !== "idle"}
        className="px-4 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50
                   text-white rounded-lg text-sm font-semibold transition-colors"
      >
        {status === "publishing" ? "Publishing..." :
         status === "done" ? "✓ Live!" :
         "🚀 Publish Update"}
      </button>
    </div>
  );
}

/**
 * Auto-save draft every 30 seconds while the designer is editing.
 * Called from Studio.tsx useEffect.
 */
export function useAutoSaveDraft(projectId: string, content: DraftContent) {
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        await api.put(`/content/${projectId}/draft`, content);
      } catch { /* Silent — don't interrupt the designer */ }
    }, 30000);
    return () => clearInterval(interval);
  }, [projectId, content]);
}
```

---

## Step 6: Version History Panel

Add to the platform UI settings for each game:

```tsx
export function ContentVersionHistory({ projectId }: { projectId: string }) {
  const [versions, setVersions] = useState<ContentVersion[]>([]);

  useEffect(() => {
    api.get(`/content/${projectId}/versions`).then(r => setVersions(r.data.versions));
  }, [projectId]);

  async function rollback(version: number) {
    if (!confirm(`Roll back to version ${version}? Players will see this version immediately.`)) return;
    await api.post(`/content/${projectId}/rollback`, { targetVersion: version });
    alert("Rolled back successfully.");
  }

  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-sm mb-3">Version History</h3>
      {versions.map(v => (
        <div key={v.version}
          className="flex items-center gap-3 p-3 bg-gray-900 border border-gray-800 rounded-lg">
          <span className="font-mono text-sm text-orange-400">v{v.version}</span>
          <span className="text-xs text-gray-400 flex-1">
            {new Date(v.publishedAt).toLocaleDateString()} ·
            {v.levelCount} levels
          </span>
          {v.isActive
            ? <span className="text-xs bg-green-900 text-green-300 px-2 py-0.5 rounded-full">Live</span>
            : <button onClick={() => rollback(v.version)}
                className="text-xs text-gray-400 hover:text-white underline">
                Restore
              </button>
          }
        </div>
      ))}
    </div>
  );
}
```

---

## Step 7: Environment Variable

Add to `.env`:
```
VITE_PROJECT_ID=         # Set at game build time — the project ID
VITE_CONTENT_API_URL=https://api.yourplatform.com
```

Add to `.env.example` with comment:
```
VITE_PROJECT_ID=         # Injected automatically at build time — do not set manually
VITE_CONTENT_API_URL=    # Your platform API URL (e.g. https://api.yourplatform.com)
```

---

## Step 8: Write Completion Status

Write `live-content-agent-complete.json`:

```json
{
  "agent": "live-content-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tablesAdded": ["LiveContent", "ContentDraft"],
  "endpointsAdded": [
    "GET /content/:projectId",
    "GET /content/:projectId/draft",
    "PUT /content/:projectId/draft",
    "POST /content/:projectId/publish",
    "POST /content/:projectId/rollback"
  ],
  "filesCreated": [
    "projects/{project-id}/game/src/engine/ContentLoader.ts"
  ],
  "filesModified": [
    "projects/{project-id}/game/src/scenes/BootScene.ts",
    "apps/web/src/pages/Studio.tsx",
    "packages/database/prisma/schema.prisma"
  ],
  "designerExperience": "Edit levels in platform → Save draft (auto every 30s) → Click Publish → Players get it on next launch",
  "playerExperience": "Launch app → ContentLoader fetches latest → Falls back to cache if offline → Falls back to bundled if first launch offline"
}
```
