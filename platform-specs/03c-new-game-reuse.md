# AGENT SPEC: Adding a New Game (Module Reuse)
**Agent Name:** new-game-agent  
**Reads:** This file + modules/registry.json + the previous game's GDD
**Writes:** A new project folder, reusing existing modules
**Depends On:** At least one game already built (modules registered)
**Use This Instead Of:** Starting from 01-game-design.md when you want to reuse work

---

## When to Use This File

Alex has built Game 1 (fox platformer). Now Alex wants to build Game 2 (underwater platformer, or a match-3, or anything else).

Instead of starting from scratch and regenerating everything:
1. Read this spec
2. Check the module registry
3. Reuse what's already built
4. Only generate what's genuinely new

This is how you go from "one game in 8 weeks" to "one game per week."

---

## Step 1: Create the New Project

```bash
./scripts/new-project.sh "Your New Game Name"
# Note the project ID it prints — you'll use it throughout
```

---

## Step 2: Run the Game Design Agent Normally

The GDD is always unique to each game. Run 01-game-design.md as normal.
The GDD tells us which modules can be reused.

---

## Step 3: Check the Module Registry

Read `modules/registry.json`. For each module needed by the new game:

| Module Needed | GDD Trigger | If `status: "ready"` | If `status: "pending"` |
|---|---|---|---|
| `core-engine` | Always | Copy from modules/ | Run 03-game-engine.md Step 3 only |
| `platformer-engine` | `gdd.meta.genre === "platformer"` | Copy from modules/ | Run 03b-platformer-engine.md |
| `match3-engine` | `gdd.meta.genre === "match-3"` | Copy from modules/ | Run 03-game-engine.md Step 5 (match-3) |
| `monetization` | Always (if monetized) | Copy from modules/ | Run 07-monetization.md |
| `ui-components` | Always | Copy from modules/ | Run 03-game-engine.md Steps 5-6 |

---

## Step 4: Copy Ready Modules

For each module with `status: "ready"`:

```bash
# Example: reusing platformer engine for Game 2
mkdir -p projects/{new-project-id}/game/src/mechanics
mkdir -p projects/{new-project-id}/game/src/engine

cp modules/platformer-engine/PlatformerEngine.ts \
   projects/{new-project-id}/game/src/mechanics/

cp modules/platformer-engine/PlatformerControls.ts \
   projects/{new-project-id}/game/src/engine/

cp modules/platformer-engine/physics.constants.ts \
   projects/{new-project-id}/game/src/mechanics/platformer/

cp modules/platformer-engine/tilemap.types.ts \
   projects/{new-project-id}/game/src/data/
```

Similarly for core engine:
```bash
mkdir -p projects/{new-project-id}/game/src/engine
cp modules/core-engine/GameEngine.ts    projects/{new-project-id}/game/src/engine/
cp modules/core-engine/AssetLoader.ts  projects/{new-project-id}/game/src/engine/
cp modules/core-engine/AudioManager.ts projects/{new-project-id}/game/src/engine/
cp modules/core-engine/SceneManager.ts projects/{new-project-id}/game/src/engine/
cp modules/core-engine/SaveManager.ts  projects/{new-project-id}/game/src/engine/
```

---

## Step 5: What Must Always Be Generated Fresh

Even with full module reuse, these are always unique to each game:

| File | Why Always Fresh |
|---|---|
| `src/data/levels.ts` | Different levels for every game |
| `src/data/config.ts` | Different title, colors, settings |
| `src/data/iap-config.ts` | Different IAP items per game |
| `capacitor.config.ts` | Different bundle ID, app name |
| `package.json` | Different project name |
| All assets | Different art style, theme, characters |
| Store metadata | Different title, description, keywords |
| `src/scenes/MenuScene.ts` | Different title, art, music |
| `src/scenes/GameScene.ts` | Wires the genre-specific engine to scenes |

Generate these by running only the relevant steps from each spec,
not the full spec — the agent should identify which steps create
these files and run only those.

---

## Step 6: Configure the Copied Modules for the New Game

Copied modules need minor updates to match the new game's GDD.

### Platformer Engine — Update Physics for New Theme

If Game 1 was a grounded forest platformer and Game 2 is underwater:

Tell the agent:
> "Read modules/platformer-engine/physics.constants.ts.
> The new game is set underwater. Update gravity to 600 (floaty),
> jump force to -400 (slow rise), terminal velocity to 400 (slow fall).
> Write the updated version to projects/{new-project-id}/game/src/mechanics/platformer/physics.constants.ts"

This is a 10-second prompt, not a 2-hour rebuild.

### Core Engine — No Changes Needed
The core engine is fully genre-agnostic. Use as-is.

### Monetization — Update IAP Items
Tell the agent:
> "Read modules/monetization/IAPManager.ts and modules/monetization/AdManager.ts.
> Copy them to projects/{new-project-id}/game/src/monetization/.
> Then read projects/{new-project-id}/gdd.json.
> Update iap-config.ts to match the new game's gdd.monetization.iapItems.
> Do not change AdManager or IAPManager — only iap-config.ts changes."

---

## Step 7: Generate New Levels

Always run fresh. Tell the agent:
> "Read platform-specs/03b-platformer-engine.md Steps 2 and 8 only (level generation).
> Read projects/{new-project-id}/gdd.json for level count and difficulty ramp.
> Generate fresh levels for this game.
> Write to projects/{new-project-id}/game/src/data/levels.ts"

---

## Step 8: Track What Was Reused

Write `projects/{new-project-id}/reuse-report.json`:

```json
{
  "projectId": "{new-project-id}",
  "basedOnGame": "{previous-project-id}",
  "modulesReused": [
    { "module": "core-engine", "changesRequired": "none" },
    { "module": "platformer-engine", "changesRequired": "physics constants only" },
    { "module": "monetization", "changesRequired": "iap-config.ts only" },
    { "module": "ui-components", "changesRequired": "none" }
  ],
  "freshlyGenerated": [
    "levels.ts",
    "all assets",
    "store metadata",
    "MenuScene.ts",
    "GameScene.ts",
    "capacitor.config.ts"
  ],
  "estimatedTimeSaved": "~60% vs full rebuild"
}
```

---

## Step 9: Continue With the Normal Pipeline

From here, run the remaining agents normally:
- 02-asset-pipeline.md (always fresh — new art style)
- 04-qa-testing.md (always run — different levels need testing)
- 05-build-deploy.md (always run — new bundle ID)
- 06-store-publishing.md (always run — new listing)

Skip:
- 03-game-engine.md Steps 3, 5 (engine already copied from modules)
- 07-monetization.md Steps 2-6 (already copied, only config changed)

---

## The Compound Effect

After 3 games built this way, your module registry looks like:

```json
{
  "core-engine":       { "status": "ready", "tested_in_games": 3 },
  "platformer-engine": { "status": "ready", "tested_in_games": 2 },
  "match3-engine":     { "status": "ready", "tested_in_games": 1 },
  "monetization":      { "status": "ready", "tested_in_games": 3 },
  "ui-components":     { "status": "ready", "tested_in_games": 3 }
}
```

Game 4 copies everything. The only things generated from scratch:
new levels, new assets, new store listing.

**Time to ship Game 1: ~6 weeks**
**Time to ship Game 4: ~2 weeks**
**Time to ship Game 8: ~1 week**

This is how the platform eventually runs itself.
