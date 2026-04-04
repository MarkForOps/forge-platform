# FORGE — Agent Prompt Templates
Copy-paste these directly into Claude Code. Replace `{PROJECT_ID}` with your actual project ID.

---

## ONE-TIME SETUP (run before anything else)

```
Read platform-specs/00-SETUP.md and execute every step in it completely.
When done, write setup-agent-complete.json at the repo root.
```

---

## INFRASTRUCTURE (run these early, can run in parallel)

### Database
```
Read platform-specs/00-MASTER.md, then execute platform-specs/10-database.md completely.
When done, write the completion status file.
```

### Backend API (run after database)
```
Read platform-specs/00-MASTER.md, then execute platform-specs/09-backend-api.md completely.
When done, write the completion status file.
```

### Platform UI — Studio Screen
```
Read platform-specs/00-MASTER.md, then execute platform-specs/08-platform-ui.md completely.
For visual reference, see docs/ui-prototype.html — reproduce this exact layout as React.
When done, write the completion status file.
```

### All Remaining UI Screens
```
Read platform-specs/00-MASTER.md, then execute platform-specs/16-platform-ui-screens.md.
The app router and all pages (Landing, Auth, NewGame, GameReady, Settings) must be complete.
When done, write the completion status file.
```

### Device Compatibility Layer
```
Read platform-specs/00-MASTER.md, then execute platform-specs/14-device-compatibility.md.
This must be applied to the game engine before any mobile testing begins.
When done, write the completion status file.
```

---

## FIRST GAME PIPELINE

### Step 1: Game Design Document
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/01-game-design.md.

My game description:
[WRITE YOUR GAME DESCRIPTION HERE]

Example: "A 2D platformer where you play as a fox running through an autumn forest.
Collect acorns, avoid owls. Cozy art style. Target Android and Web."

When done, write the completion status file at projects/{PROJECT_ID}/game-design-agent-complete.json
```

### Step 2A: AI Asset Generation (if no custom art)
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/02-asset-pipeline.md.
The GDD is at projects/{PROJECT_ID}/gdd.json.
When done, write the completion status file.
```

### Step 2B: User Art Processing (if uploading custom art)
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/02b-art-intake.md.
The uploaded art file is at: projects/{PROJECT_ID}/uploads/character.png
The GDD is at projects/{PROJECT_ID}/gdd.json.
When done, write the completion status file.
```

### Step 3A: Platformer Engine
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md.
Then read platform-specs/03-game-engine.md for the core engine.
Then read and fully execute platform-specs/03b-platformer-engine.md.
The GDD is at projects/{PROJECT_ID}/gdd.json.
The asset manifest is at projects/{PROJECT_ID}/assets/manifest.json.
After building, register the module in modules/registry.json.
When done, write the completion status file.
```

### Step 3B: Runner Engine
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md.
Then read platform-specs/03-game-engine.md for the core engine.
Then read and fully execute platform-specs/11-runner-engine.md.
After building, register the module in modules/registry.json.
When done, write the completion status file.
```

### Step 3C: Match-3 Engine
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md.
Then read platform-specs/03-game-engine.md for the core engine.
Then read and fully execute platform-specs/12-match3-engine.md.
After building, register the module in modules/registry.json.
When done, write the completion status file.
```

### Step 3D: Idle Engine
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md.
Then read platform-specs/03-game-engine.md for the core engine.
Then read and fully execute platform-specs/13-idle-engine.md.
After building, register the module in modules/registry.json.
When done, write the completion status file.
```

### Step 4: Scoring System (run parallel with Step 3)
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/04b-scoring-system.md.
The GDD is at projects/{PROJECT_ID}/gdd.json.
When done, write the completion status file.
```

### Step 5: Monetization (run parallel with Step 3)
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/07-monetization.md.
The GDD is at projects/{PROJECT_ID}/gdd.json.
The game source is at projects/{PROJECT_ID}/game/src/.
When done, write the completion status file.
```

### Step 6: QA Testing
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/04-qa-testing.md.
Review the game at projects/{PROJECT_ID}/game/src/.
Fix all P0 and P1 issues before marking complete.
When done, write the completion status file.
```

### Step 7: Level Editor
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/15-level-editor.md.
For visual reference, see docs/level-editor-prototype.html.
The GDD is at projects/{PROJECT_ID}/gdd.json.
When done, write the completion status file.
```

### Step 8: Platform Targeting + Build
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md.
First execute platform-specs/05b-platform-targeting.md (platform picker UI + web/APK export).
Then execute platform-specs/05-build-deploy.md (Fastlane signed builds).
Target platforms: Android + Web
When done, write both completion status files.
```

### Step 9: Store Publishing
```
The project ID is: {PROJECT_ID}
Read platform-specs/00-MASTER.md, then execute platform-specs/06-store-publishing.md.
The build artifacts are at projects/{PROJECT_ID}/builds/.
Generate all store metadata, screenshots, and submit for review.
When done, write the completion status file.
```

---

## SECOND GAME (Module Reuse)

```
The NEW project ID is: {NEW_PROJECT_ID}
The PREVIOUS project ID is: {OLD_PROJECT_ID}

Read platform-specs/00-MASTER.md, then execute platform-specs/03c-new-game-reuse.md.

New game description:
[WRITE YOUR NEW GAME DESCRIPTION HERE]

Check modules/registry.json first — copy any ready modules instead of rebuilding.
When done, write reuse-report.json in the new project folder.
```

---

## PLATFORM LAUNCH PREP (run before opening to users)

### Analytics
```
Read platform-specs/00-MASTER.md, then execute platform-specs/17-analytics.md.
Set up both in-game analytics SDK and the platform dashboard.
When done, write the completion status file.
```

### Creator Payouts
```
Read platform-specs/00-MASTER.md, then execute platform-specs/18-creator-payouts.md.
Set up Stripe Connect for creator revenue sharing.
When done, write the completion status file.
```

### Testing Infrastructure
```
Read platform-specs/00-MASTER.md, then execute platform-specs/19-testing-infrastructure.md.
Write unit tests for all game engines and configure Firebase Test Lab.
When done, write the completion status file.
```

### Hosting + Deployment
```
Read platform-specs/00-MASTER.md, then execute platform-specs/20-hosting-deployment.md.
Configure Railway for backend, Vercel for frontend, Neon for database.
Set up the Stripe webhook endpoint.
When done, write the completion status file.
```

### Launch Checklist
```
Read platform-specs/00-MASTER.md, then execute platform-specs/21-launch-checklist.md.
Write all legal pages (Privacy, Terms, Help).
Verify every item in the checklist.
Update launch-status.json with final status.
When done, confirm the platform is launch-ready.
```

---

## USEFUL UTILITY PROMPTS

### Fix a failing build
```
The project ID is: {PROJECT_ID}
The game build at projects/{PROJECT_ID}/game/ is failing.
Read the error, trace it to the source, fix it, and confirm the build passes.
Run: cd projects/{PROJECT_ID}/game && npm install && npm run build
```

### Update a game after changes
```
The project ID is: {PROJECT_ID}
The game design has changed. Re-run QA (04-qa-testing.md) and rebuild (05b + 05).
Do not regenerate assets or levels — only fix what QA catches.
```

### Register a new module
```
A new module has been built in projects/{OLD_PROJECT_ID}/game/src/mechanics/{ModuleName}.ts
Copy it to modules/{module-name}/ and update modules/registry.json with status "ready".
```

### Debug a spec that didn't complete
```
The agent running platform-specs/{spec-file}.md did not complete.
No completion status file exists.
Read the spec file from the beginning. Identify what step was reached.
Write a blocked status file explaining exactly what is missing or failing.
```
