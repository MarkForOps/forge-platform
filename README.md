# FORGE — AI Game Platform
### Build it by prompting. Ship it by clicking.

A complete spec-driven system for building an AI-powered mobile game creation platform.
Built by a vibe coder using multi-agent development. Every piece has an MD file.
Every MD file is an agent instruction.

---

## What This Is

FORGE is two things in one repo:

**1. The Platform** — a web app where vibe game designers describe a game, upload their art,
and get a published Android/iOS/Web game without writing code.

**2. The Build System** — a set of 28 MD spec files that tell AI agents exactly what to build.
You (the vibe coder) direct agents. Agents write the code.

---

## Quick Start (Day 1 in VS Code)

### Step 1: Open this folder in VS Code
```bash
cd forge-platform
code .
```

### Step 2: Start Claude Code in the terminal
```bash
# Install if you haven't already:
npm install -g @anthropic-ai/claude-code
claude
```

### Step 3: Run the setup agent (do this once)
Paste this into Claude Code:
```
Read platform-specs/00-SETUP.md completely, then execute every step in it.
When done, write setup-agent-complete.json at the repo root.
```

### Step 4: Fill in your .env file
```bash
cp .env.example .env
# Open .env and fill in your API keys
# See .env.example — every key has a comment with where to get it
# You need at minimum: ANTHROPIC_API_KEY, DATABASE_URL
# Skip store/payment keys until you're ready to publish
```

### Step 5: Start your first game
```bash
./scripts/new-project.sh "Fox Forest Run"
# Copy the project ID it prints — you'll need it
```

Then paste into Claude Code:
```
The project ID is: fox-forest-adventure-20260404-143022
Read platform-specs/00-MASTER.md, then execute platform-specs/01-game-design.md.
My game description: A 2D platformer where a fox runs through an autumn forest,
collecting acorns and avoiding owls. Cozy art style, relaxing music.
Target: Android and Web.
```

---

## Building the Platform Itself (Parallel Track)

While your first game pipeline runs, build the platform UI and backend.
Open additional Claude Code sessions (one per spec):

**Session A — Database (run first):**
```
Read platform-specs/00-MASTER.md, then execute platform-specs/10-database.md completely.
```

**Session B — Backend API (after database):**
```
Read platform-specs/00-MASTER.md, then execute platform-specs/09-backend-api.md completely.
```

**Session C — Platform UI:**
```
Read platform-specs/00-MASTER.md, then execute platform-specs/08-platform-ui.md.
Then execute platform-specs/16-platform-ui-screens.md.
Reference the design from docs/ui-prototype.html for visual direction.
```

**Session D — Level Editor:**
```
Read platform-specs/00-MASTER.md, then execute platform-specs/15-level-editor.md.
Reference docs/level-editor-prototype.html for the exact UX to reproduce.
```

---

## The Complete Spec File Index

### Foundation (run these first)
| File | Builds | Run Order |
|------|--------|-----------|
| `00-SETUP.md` | Repo structure, module registry, env setup | 1st — always |
| `00-MASTER.md` | Read this before every agent session | Every time |
| `10-database.md` | PostgreSQL schema + Prisma | 2nd |
| `09-backend-api.md` | Node.js REST API + pipeline worker | After database |

### Game Pipeline (makes the actual games)
| File | Builds | Depends On |
|------|--------|-----------|
| `01-game-design.md` | GDD from user description | Nothing |
| `02-asset-pipeline.md` | AI-generated art + audio | 01 |
| `02b-art-intake.md` | User-uploaded art processing | 01 |
| `03-game-engine.md` | Core engine (read even for specific genres) | 01 + 02 |
| `03b-platformer-engine.md` | Full platformer physics + tilemap | 03 |
| `03c-new-game-reuse.md` | Reuse modules from previous games | First game done |
| `04-qa-testing.md` | Code review + App Store compliance | 03 |
| `04b-scoring-system.md` | Scoring rules UI + ScoringSystem.ts | 03 |
| `05-build-deploy.md` | Fastlane iOS/Android build pipeline | 04 |
| `05b-platform-targeting.md` | Platform picker + APK/web export | 05 |
| `06-store-publishing.md` | Store metadata + screenshots + submission | 05 |
| `07-monetization.md` | Ads (AppLovin) + IAP (RevenueCat) | 03 |

### Genre Engines (pick what you need)
| File | Builds | When to Use |
|------|--------|-------------|
| `03b-platformer-engine.md` | Run/jump physics, tilemap, camera | Platformer games |
| `11-runner-engine.md` | Procedural obstacles, speed scaling | Endless runner games |
| `12-match3-engine.md` | Grid, matching, cascades, specials | Match-3 puzzle games |
| `13-idle-engine.md` | Resources, producers, offline progress | Idle/clicker games |

### Platform UI (the web studio designers use)
| File | Builds | Depends On |
|------|--------|-----------|
| `08-platform-ui.md` | Main studio editor screen | Database + API |
| `15-level-editor.md` | In-browser tile level editor | Genre engine |
| `16-platform-ui-screens.md` | Landing, auth, onboarding, game ready | 08 |

### Platform Infrastructure
| File | Builds | When |
|------|--------|------|
| `14-device-compatibility.md` | Virtual resolution, safe areas, notch | Before mobile testing |
| `17-analytics.md` | Player analytics + dashboard | After first game ships |
| `18-creator-payouts.md` | Stripe Connect + revenue share | Before platform launch |
| `19-testing-infrastructure.md` | Unit tests + Firebase Test Lab | Before platform launch |
| `20-hosting-deployment.md` | Railway + Vercel + Neon setup | Before platform launch |
| `21-launch-checklist.md` | Legal, app store, final checks | Last |

---

## How Agent Sessions Work

Every agent prompt follows this pattern:
```
[Context] + [Spec file to execute] + [Any project-specific details]
```

**Always include the project ID** — agents don't know it otherwise:
```
The project ID is: my-game-20260404-143022
Read platform-specs/00-MASTER.md, then execute platform-specs/03b-platformer-engine.md.
```

**Run independent specs in parallel** — open multiple Claude Code sessions:
- Session 1: spec 01 (game design)
- Session 2: spec 10 (database)  
- Session 3: spec 08 (platform UI)

These don't depend on each other and can run simultaneously.

**Check completion files** — each spec writes a `{agent}-complete.json` when done.
If it doesn't exist, the agent didn't finish.

---

## Adding a Second Game (Module Reuse)

After your first game is done:
```bash
./scripts/new-project.sh "Ocean Runner"
```

Then:
```
The NEW project ID is: ocean-runner-20260404-160022
The PREVIOUS project ID is: fox-forest-adventure-20260404-143022
Read platform-specs/00-MASTER.md, then execute platform-specs/03c-new-game-reuse.md.
New game description: An endless runner where you surf ocean waves,
dodge rocks and sharks, collect shells. Bright tropical art style.
```

The reuse agent checks modules/registry.json, copies what's already built
(core engine, monetization, scoring), and only generates what's new
(levels, assets, store listing). Each game gets faster.

---

## Tech Stack Reference

| Layer | Technology | Notes |
|-------|-----------|-------|
| Frontend | React + TypeScript + Tailwind | Vite bundler |
| Backend | Node.js + Express | TypeScript throughout |
| Database | PostgreSQL + Prisma | Hosted on Neon (free tier) |
| Queue | BullMQ + Redis | Hosted on Upstash (free tier) |
| AI | Anthropic Claude API | Sonnet for agents, Opus for orchestration |
| Images | fal.ai FLUX | Background removal via remove.bg |
| Audio | Suno API | Music + SFX generation |
| Game runtime | TypeScript + Capacitor | Web → iOS/Android |
| Build | Fastlane + GitHub Actions | macOS runner for iOS |
| Payments | Stripe + Stripe Connect | Creator payouts via Connect |
| Hosting | Vercel (frontend) + Railway (backend) | Both have free tiers |
| Storage | AWS S3 | Game assets + builds |

---

## Project Status Tracking

`launch-status.json` at the repo root tracks which specs are complete.
Update it as each agent finishes:

```json
{
  "specsComplete": {
    "00-SETUP": true,
    "10-database": true,
    "01-game-design": false,
    ...
  }
}
```

When all values are `true`, the platform is launch-ready.

---

## Key Design Decisions (Don't Change These Without Reading Why)

**Virtual resolution (540×960)** — all games run at this logical size.
The DeviceAdapter in `14-device-compatibility.md` scales to any real screen.
Changing this breaks all existing level data.

**Module registry** — `modules/registry.json` tracks every built engine.
Always check it before building a new genre engine — you may already have it.

**Project ID format** — `{slug}-{YYYYMMDD-HHMMSS}`. Always generated by
`scripts/new-project.sh`. Never create project folders manually.

**Character manifest** — `character-manifest.json` is the contract between
art intake (02b) and the game engine (03+). The engine never uses hardcoded
asset keys — it always reads this file.

---

## Getting Help

- Each spec file has an "Error Handling" or "If Blocked" section
- The `launch-status.json` shows you exactly where you are
- If an agent gets stuck, tell it: *"Read the spec file again from the top and
  write a blocked status file explaining what's missing"*
- The UI prototype files in `docs/` show the exact visual target for agents
  building the platform UI

---

*FORGE — from idea to app store, spec by spec.*
