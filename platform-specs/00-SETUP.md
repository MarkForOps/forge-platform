# AGENT SPEC: Environment Setup
**Agent Name:** setup-agent
**Reads:** This file only
**Writes:** Repo structure + .env.example + scripts/new-project.sh
**Depends On:** Nothing — run this FIRST, before any other agent
**Next Agent:** After this completes, run 10-database.md and 01-game-design.md

---

## Who This Is For

You are a hobbyist. You have VS Code. You want to make a game.
This spec sets up everything you need before any game can be built.
Follow every step in order. Do not skip steps.

---

## Step 1: Verify Prerequisites

Ask the human to confirm each of these before continuing:

**Required software — check by running these commands:**
```bash
node --version     # Must be 20.x or higher
npm --version      # Must be 10.x or higher  
git --version      # Any recent version
```

**If Node.js is not installed:**
→ Go to https://nodejs.org and download the LTS version (20.x)
→ Run the installer
→ Restart VS Code
→ Re-run `node --version` to confirm

**Mac only — required for iOS builds:**
```bash
xcode-select --version   # Must be installed
ruby --version           # Must be 3.x or higher
```
→ If Xcode command line tools missing: `xcode-select --install`
→ If Ruby is wrong version: install via https://rbenv.org

**Write to setup-prereqs-check.json:**
```json
{
  "nodeVersion": "<result of node --version>",
  "npmVersion": "<result of npm --version>",
  "gitVersion": "<result of git --version>",
  "xcodeAvailable": true,
  "rubyVersion": "<result of ruby --version>",
  "allPrereqsMet": true
}
```

---

## Step 2: Create the Repository

```bash
# In whatever folder you want to work in:
mkdir ai-game-platform
cd ai-game-platform
git init
```

Create this exact folder structure:
```bash
mkdir -p platform-specs
mkdir -p apps/web
mkdir -p apps/api
mkdir -p apps/game-runtime
mkdir -p packages/shared-types/src
mkdir -p packages/ai-pipeline/src
mkdir -p packages/asset-pipeline/src
mkdir -p packages/database/prisma
mkdir -p projects          # ← game projects live here
mkdir -p modules           # ← reusable game modules live here (NEW)
mkdir -p infra/fastlane
mkdir -p infra/github-actions
mkdir -p scripts
```

---

## Step 3: Create the Project ID Script

A project ID uniquely identifies each game. Every agent needs to know it.
Write `scripts/new-project.sh`:

```bash
#!/bin/bash
# Usage: ./scripts/new-project.sh "My Fox Platformer"
# Creates a new project folder and prints the project ID

GAME_NAME="${1:-my-game}"
# Convert to slug: lowercase, spaces to hyphens, remove special chars
SLUG=$(echo "$GAME_NAME" | tr '[:upper:]' '[:lower:]' | sed 's/ /-/g' | sed 's/[^a-z0-9-]//g')
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
PROJECT_ID="${SLUG}-${TIMESTAMP}"

mkdir -p "projects/${PROJECT_ID}"

# Write project manifest — all agents read this
cat > "projects/${PROJECT_ID}/project.json" << EOF
{
  "projectId": "${PROJECT_ID}",
  "gameName": "${GAME_NAME}",
  "createdAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "status": "pending",
  "currentStage": 0,
  "completedAgents": []
}
EOF

echo "Project created: ${PROJECT_ID}"
echo "Project folder: projects/${PROJECT_ID}"
echo ""
echo "Now tell your agent:"
echo "  PROJECT_ID=${PROJECT_ID}"
echo "  Read platform-specs/00-MASTER.md, then execute platform-specs/01-game-design.md"
echo "  The project ID is: ${PROJECT_ID}"
```

Make it executable:
```bash
chmod +x scripts/new-project.sh
```

**How Alex uses this:**
```bash
./scripts/new-project.sh "Fox Forest Adventure"
# Output: Project created: fox-forest-adventure-20260404-143022
```

Then Alex tells the agent: *"The project ID is fox-forest-adventure-20260404-143022. Read 00-MASTER.md then execute 01-game-design.md."*

---

## Step 4: Create the Module Registry

This is what allows game 2 to reuse what game 1 built.
Write `modules/registry.json`:

```json
{
  "version": "1.0",
  "description": "Registry of reusable game modules. Add entries here when a module is proven and should be reused across games.",
  "modules": {
    "core-engine": {
      "status": "pending",
      "path": null,
      "description": "GameEngine, InputManager, AssetLoader, AudioManager, SceneManager, SaveManager",
      "builtInProject": null,
      "lastUpdated": null
    },
    "platformer-engine": {
      "status": "pending", 
      "path": null,
      "description": "PlatformerEngine with physics, tilemap, collision, camera",
      "builtInProject": null,
      "lastUpdated": null
    },
    "match3-engine": {
      "status": "pending",
      "path": null,
      "description": "MatchThreeEngine with grid, matching, cascades",
      "builtInProject": null,
      "lastUpdated": null
    },
    "monetization": {
      "status": "pending",
      "path": null,
      "description": "AdManager + IAPManager + ShopModal",
      "builtInProject": null,
      "lastUpdated": null
    },
    "ui-components": {
      "status": "pending",
      "path": null,
      "description": "Button, Modal, ProgressBar, HUD",
      "builtInProject": null,
      "lastUpdated": null
    }
  }
}
```

When a module is built for the first time in a project, the completing agent updates this file:
```json
"platformer-engine": {
  "status": "ready",
  "path": "modules/platformer-engine/",
  "description": "PlatformerEngine with physics, tilemap, collision, camera",
  "builtInProject": "fox-forest-adventure-20260404-143022",
  "lastUpdated": "2026-04-04T14:30:22Z"
}
```

Game 2's agent checks this registry first. If `status` is `"ready"`, it copies from `modules/` instead of regenerating.

---

## Step 5: Create the .env File

Write `.env.example` (this gets committed to git as a template):

```bash
# ── AI SERVICES ──────────────────────────────
ANTHROPIC_API_KEY=          # Get from: console.anthropic.com → API Keys
FAL_API_KEY=                # Get from: fal.ai → Dashboard → API Keys
SUNO_API_KEY=               # Get from: suno.com → Account → API

# ── AWS (for storing game assets and builds) ─
AWS_ACCESS_KEY_ID=          # Get from: AWS Console → IAM → Users → Security credentials
AWS_SECRET_ACCESS_KEY=      # Same as above
AWS_S3_BUCKET=              # The name of your S3 bucket (create one in AWS Console)
AWS_REGION=us-east-1        # Change to your preferred region

# ── DATABASE ─────────────────────────────────
DATABASE_URL=postgresql://postgres:password@localhost:5432/gameplatform
# For local development: install PostgreSQL, create database named 'gameplatform'
# For production: use Neon.tech (free tier) — they give you a connection string

# ── REDIS (for job queue) ────────────────────
REDIS_URL=redis://localhost:6379
# For local development: install Redis
# For production: use Upstash (free tier)

# ── PAYMENTS ─────────────────────────────────
STRIPE_SECRET_KEY=          # Get from: dashboard.stripe.com → Developers → API keys
STRIPE_WEBHOOK_SECRET=      # Get from: dashboard.stripe.com → Webhooks
STRIPE_CREATOR_PRICE_ID=    # Created in Stripe dashboard → Products
STRIPE_PRO_PRICE_ID=        # Created in Stripe dashboard → Products
STRIPE_STUDIO_PRICE_ID=     # Created in Stripe dashboard → Products

# ── APP STORE (iOS) ──────────────────────────
APPLE_TEAM_ID=              # Get from: developer.apple.com → Account → Membership
APPLE_BUNDLE_ID=            # e.g. com.yourname.foxforestadventure
APPLE_ID=                   # Your Apple ID email
APPLE_ITC_TEAM_ID=          # App Store Connect team ID (find in App Store Connect URL)
ASC_KEY_ID=                 # App Store Connect API key ID
ASC_ISSUER_ID=              # App Store Connect issuer ID
ASC_KEY_PATH=               # Path to downloaded .p8 key file

# ── GOOGLE PLAY (Android) ────────────────────
GOOGLE_PLAY_PACKAGE_NAME=   # e.g. com.yourname.foxforestadventure
GOOGLE_PLAY_JSON_KEY_PATH=  # Path to service account JSON key file

# ── ANDROID SIGNING ──────────────────────────
ANDROID_KEYSTORE_PATH=      # Path to your .keystore file
ANDROID_KEYSTORE_PASSWORD=  # Password you set when creating keystore
ANDROID_KEY_ALIAS=          # Alias you set when creating keystore
ANDROID_KEY_PASSWORD=       # Key password (often same as keystore password)

# ── PLATFORM ─────────────────────────────────
FRONTEND_URL=http://localhost:5173
PORT=3000

# ── AD NETWORKS ──────────────────────────────
APPLOVIN_SDK_KEY=           # Get from: dash.applovin.com → Account → Keys
REWARDED_AD_UNIT_IOS=       # Created in AppLovin dashboard
REWARDED_AD_UNIT_ANDROID=   # Created in AppLovin dashboard
INTERSTITIAL_AD_UNIT_IOS=   # Created in AppLovin dashboard
INTERSTITIAL_AD_UNIT_ANDROID= # Created in AppLovin dashboard
REVENUECAT_IOS_KEY=         # Get from: app.revenuecat.com → Project → API Keys
REVENUECAT_ANDROID_KEY=     # Get from: app.revenuecat.com → Project → API Keys
```

Then:
```bash
cp .env.example .env
# Now fill in .env with your actual values
```

Write a guide file `docs/getting-api-keys.md` with step-by-step instructions for getting each key. Include direct links, not just service names.

---

## Step 6: Install Global Tools

```bash
# Install pnpm (faster than npm, handles monorepos better)
npm install -g pnpm

# Install Fastlane (Mac only, for store submission)
# Only needed when you're ready to publish — skip for now
# sudo gem install fastlane

# Install the Capacitor CLI
npm install -g @capacitor/cli

# Verify
pnpm --version
cap --version
```

---

## Step 7: Create Root package.json

Write `package.json` at the repo root:

```json
{
  "name": "ai-game-platform",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "scripts": {
    "new-game": "bash scripts/new-project.sh",
    "db:migrate": "cd packages/database && npx prisma migrate dev",
    "db:seed": "cd packages/database && npx prisma db seed",
    "db:studio": "cd packages/database && npx prisma studio",
    "api:dev": "cd apps/api && npm run dev",
    "web:dev": "cd apps/web && npm run dev"
  },
  "engines": {
    "node": ">=20.0.0"
  }
}
```

---

## Step 8: Create .gitignore

Write `.gitignore`:

```
# Environment
.env
*.env.local

# Dependencies
node_modules/
.pnpm-store/

# Build outputs
dist/
build/
.vite/

# Game builds (large binary files)
projects/*/builds/
projects/*/game/ios/
projects/*/game/android/

# Prisma
packages/database/prisma/migrations/

# OS files
.DS_Store
Thumbs.db

# Editor
.vscode/settings.json
.idea/

# Logs
*.log
npm-debug.log*
```

---

## Step 9: Write Completion Status

Write `setup-agent-complete.json` at the repo root:

```json
{
  "agent": "setup-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "repoCreated": true,
  "moduleRegistryCreated": true,
  "envExampleCreated": true,
  "nextSteps": [
    "Fill in .env with your API keys (see docs/getting-api-keys.md)",
    "Run: ./scripts/new-project.sh 'Your Game Name'",
    "Tell your agent the project ID and point it at 01-game-design.md",
    "Run 10-database.md in a separate agent to set up the database"
  ]
}
```
