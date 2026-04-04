# AI GAME PLATFORM — MASTER SPEC
**Read this file first. Every agent starts here.**

---

## What We Are Building

An AI-powered game creation platform. A user describes a game in plain language. The platform produces a fully playable, monetized, published mobile game — no coding required on their part.

This is built spec-first. Each pipeline piece has its own MD file. You are an agent assigned to one piece. Read your assigned MD file and execute it completely before reporting back.

---

## Platform Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Frontend | React + TypeScript + Tailwind | Fast, component-based, vibe-codeable |
| Backend API | Node.js + Express | Simple, fast to scaffold with agents |
| Database | PostgreSQL + Prisma ORM | Structured data, easy schema migrations |
| Job Queue | BullMQ + Redis | Async asset generation jobs |
| AI / LLM | Anthropic Claude API (Sonnet for tasks, Opus for orchestration) | Best reasoning, best instruction-following |
| Image Gen | fal.ai (FLUX models) | Fast, API-based, style-consistent |
| Audio Gen | Suno API | Music + SFX generation |
| Game Runtime | TypeScript + Capacitor | Web game compiled to iOS/Android |
| Build/CI | Fastlane + GitHub Actions | Automated signing and store submission |
| Hosting | Railway or Render (platform backend) | Simple deployment, no DevOps overhead |
| Storage | AWS S3 | Game assets, builds, exports |
| Payments | Stripe | Subscription billing |

---

## Monorepo Structure

```
/
├── platform-specs/          ← YOU ARE HERE — agent instruction files
├── apps/
│   ├── web/                 ← React frontend (the studio UI)
│   ├── api/                 ← Node.js backend
│   └── game-runtime/        ← TypeScript game engine
├── packages/
│   ├── shared-types/        ← TypeScript interfaces shared across apps
│   ├── ai-pipeline/         ← LLM orchestration logic
│   └── asset-pipeline/      ← Image/audio generation wrappers
├── infra/
│   ├── fastlane/            ← iOS/Android build automation
│   └── github-actions/      ← CI/CD workflows
└── scripts/                 ← Utility scripts
```

---

## Data Flow (How a Game Gets Made)

```
User types game description
        ↓
[01] Game Design Agent → produces GDD.json
        ↓
[02] Asset Pipeline Agent → produces /assets/ folder (art, audio)
        ↓
[03] Game Engine Agent → produces /game/ folder (playable build)
        ↓
[04] QA Agent → produces qa-report.json, triggers fixes
        ↓
[05] Build Agent → produces signed .ipa and .aab files
        ↓
[06] Publishing Agent → submits to App Store + Google Play
        ↓
[07] Monetization Agent → wires ads + IAP into the build
```

Agents 02 and 07 can run in parallel.
Agents 03 depends on 01 and 02 being complete.
Agents 04, 05, 06 are sequential.

---

## Shared Data Contract

Every agent reads from and writes to a **project folder** with this structure:

```
/projects/{project-id}/
  ├── gdd.json              ← Game Design Document (output of 01)
  ├── assets/
  │   ├── sprites/          ← 2D art (output of 02)
  │   ├── backgrounds/      ← Scene backgrounds (output of 02)
  │   ├── ui/               ← Buttons, panels, icons (output of 02)
  │   ├── audio/            ← Music + SFX (output of 02)
  │   └── style-lock.json   ← Visual style parameters (output of 02)
  ├── game/
  │   ├── src/              ← Game source code (output of 03)
  │   └── public/           ← Static assets bundled into game
  ├── qa/
  │   └── report.json       ← QA findings (output of 04)
  ├── builds/
  │   ├── game.ipa          ← Signed iOS build (output of 05)
  │   └── game.aab          ← Signed Android build (output of 05)
  └── store/
      ├── metadata.json     ← Store listing data (output of 06)
      └── screenshots/      ← Store screenshots (output of 06)
```

---

## Agent Rules (Apply to Every Agent)

1. **Read your spec file completely before writing any code**
2. **Check the project folder for existing outputs** before generating — never overwrite without checking
3. **Write to the correct output path** as specified in your spec file
4. **Report completion** by writing a `{agent-name}-complete.json` status file with timestamp and summary
5. **Report blockers** by writing a `{agent-name}-blocked.json` file explaining what is missing
6. **Never ask the user for clarification** — make a reasonable decision and document it in your completion report
7. **All code must be TypeScript** unless the spec file specifies otherwise
8. **All functions must have JSDoc comments** — this platform will be read by future agents

---

## Environment Variables (All Agents Need These)

```
ANTHROPIC_API_KEY=
FAL_API_KEY=
SUNO_API_KEY=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_BUCKET=
DATABASE_URL=
REDIS_URL=
STRIPE_SECRET_KEY=
APPLE_TEAM_ID=
APPLE_BUNDLE_ID=
GOOGLE_PLAY_PACKAGE_NAME=
```

Set these in `.env` at the repo root. Never commit this file.

---

## Pipeline Spec Files

| File | Agent Assignment | Depends On |
|---|---|---|
| 01-game-design.md | Game Design Agent | Nothing — runs first |
| 02-asset-pipeline.md | Asset Agent | 01 complete |
| 03-game-engine.md | Engine Agent | 01 + 02 complete |
| 04-qa-testing.md | QA Agent | 03 complete |
| 05-build-deploy.md | Build Agent | 04 complete |
| 06-store-publishing.md | Publishing Agent | 05 complete |
| 07-monetization.md | Monetization Agent | 03 complete (parallel with 04) |
| 08-platform-ui.md | Frontend Agent | Can start anytime |
| 09-backend-api.md | Backend Agent | Can start anytime |
| 10-database.md | Database Agent | Must run before 09 |

---

## Pipeline Spec Files — Complete Index

| File | Builds | Depends On |
|---|---|---|
| **00-SETUP.md** | Repo structure, module registry, .env | Run once — before anything |
| **00-MASTER.md** | This file — read before every session | Always |
| **10-database.md** | PostgreSQL schema + Prisma | Run 2nd |
| **09-backend-api.md** | Node.js API + pipeline worker | After database |
| 01-game-design.md | GDD generator from description | Nothing |
| 02-asset-pipeline.md | AI-generated art + audio | 01 complete |
| 02b-art-intake.md | User-uploaded art processing | 01 complete |
| 03-game-engine.md | Core engine (always read this) | 01 + 02 complete |
| **03b-platformer-engine.md** | Full platformer physics + tilemap | 03 |
| **11-runner-engine.md** | Endless runner procedural engine | 03 |
| **12-match3-engine.md** | Match-3 grid, cascades, specials | 03 |
| **13-idle-engine.md** | Idle/clicker resource engine | 03 |
| 03c-new-game-reuse.md | Module reuse for game 2+ | First game done |
| 04-qa-testing.md | Code review + compliance | 03 complete |
| 04b-scoring-system.md | Scoring rules UI + ScoringSystem | 03 complete |
| 05-build-deploy.md | Fastlane iOS/Android pipeline | 04 complete |
| 05b-platform-targeting.md | Platform picker + APK/web export | 05 |
| 06-store-publishing.md | Store metadata + submission | 05 complete |
| 07-monetization.md | AppLovin ads + RevenueCat IAP | 03 complete |
| 08-platform-ui.md | Studio editor screen (main UI) | Database + API |
| **14-device-compatibility.md** | Virtual resolution + safe areas | 03 complete |
| **15-level-editor.md** | In-browser tile level editor | 08 + genre engine |
| **16-platform-ui-screens.md** | Landing, auth, onboarding, settings | 08 |
| **17-analytics.md** | Player analytics + dashboard | Database + API |
| **18-creator-payouts.md** | Stripe Connect + revenue share | Database + API |
| **19-testing-infrastructure.md** | Unit tests + Firebase Test Lab | All engines |
| **20-hosting-deployment.md** | Railway + Vercel + Neon setup | Everything |
| **21-launch-checklist.md** | Legal, stores, final checks | Last |

Bold = added in this session. Run in order where dependencies exist; run in parallel where they don't.

---

## How to Use This System (Vibe Coder Quick Reference)

**Starting any agent session:**
```
The project ID is: {your-project-id}
Read platform-specs/00-MASTER.md, then execute platform-specs/{spec-file}.md completely.
When done, write the completion status file.
```

**Starting your first game:**
```bash
./scripts/new-project.sh "My Game Name"
```
Then copy the printed project ID into your agent prompt.

**Running multiple agents in parallel:**
Open separate Claude Code terminal sessions — each handles one spec independently.
Specs 01, 08, 09, 10 can all run simultaneously from a fresh repo.

**Checking if a spec finished:**
Look for `{agent-name}-complete.json` in the project or component folder.
If it doesn't exist, the agent didn't finish — run it again.

**When an agent gets stuck:**
> "Read the spec file again from the top. Write a blocked status file
> explaining exactly what you need to continue."

**Adding a second game:**
> "The NEW project ID is {id2}. The PREVIOUS project ID is {id1}.
> Read 00-MASTER.md then execute 03c-new-game-reuse.md."

