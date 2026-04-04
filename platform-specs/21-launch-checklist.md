# AGENT SPEC: Platform Launch Checklist
**Agent Name:** launch-agent
**Reads:** All previous specs
**Writes:** Legal pages, help content, onboarding tooltips, README
**Run:** Last — after everything else is built

---

## Pre-Launch Checklist

Work through every item. Mark complete in `launch-status.json`.

### Technical
- [ ] All 20 spec files executed and completion status files written
- [ ] `npm test` passes with zero failures
- [ ] `npm run build` succeeds for both `apps/web` and `apps/api`
- [ ] Prisma migrations all applied on production database
- [ ] All environment variables set in Railway and Vercel
- [ ] Stripe webhook receiving and processing events
- [ ] Firebase Test Lab run on 4 Android devices — all passing
- [ ] SSL certificate active on custom domain
- [ ] Health check endpoint responding at `/health`

### Legal (Required Before Public Launch)
- [ ] Privacy policy written and hosted at `/privacy`
- [ ] Terms of service written and hosted at `/terms`
- [ ] Cookie policy (if using analytics cookies)
- [ ] GDPR compliance: data deletion request flow exists
- [ ] COPPA: age gate if any game is rated for children

### App Store Accounts
- [ ] Google Play Console developer account created ($25 one-time)
- [ ] Platform's managed keystore generated and stored encrypted
- [ ] At least one test app published to Play Store internal testing
- [ ] Apple Developer account (when iOS tier is offered, $99/year)

### Business
- [ ] Stripe account verified and live mode enabled
- [ ] Creator payout minimum ($10) documented in terms
- [ ] Revenue share percentage (15%) documented in terms
- [ ] Support email configured (support@yourplatform.com)

---

## Legal Pages

Write `apps/web/src/pages/Privacy.tsx` — privacy policy covering:
- What data is collected (email, game analytics, payment info)
- How it's used (provide service, improve platform)
- Third parties (Stripe, AppLovin, RevenueCat)
- Data deletion: email support@yourplatform.com
- GDPR/CCPA rights

Write `apps/web/src/pages/Terms.tsx` — terms of service covering:
- User owns their game content and art
- Platform takes revenue share as documented
- Platform can remove games violating app store policies
- No guarantee of app store approval
- Limitation of liability

Write `apps/web/src/pages/Help.tsx` — help center with these articles:
- "How to install an APK on Android" (with step-by-step screenshots)
- "How to submit to Google Play Store"
- "How to upload a sprite sheet"
- "What is a character animation state?"
- "How payouts work"
- "What happens if my game gets rejected?"

---

## User Onboarding — Empty States and Tooltips

Write `apps/web/src/components/onboarding/Tooltips.tsx`:

```tsx
/**
 * First-time user tooltips that appear on key UI elements.
 * Dismissed permanently via localStorage.
 * Keep tooltips to one sentence each — this is a mobile game platform,
 * not a documentation site.
 */

const TOOLTIPS = {
  newGameButton:   "Start here — describe your game in plain language",
  promptInput:     "The more specific you are, the better the game. Include theme, mechanics, and feel.",
  artUpload:       "Upload any character image — we handle backgrounds, sizing, and animation",
  levelEditor:     "Paint tiles like a drawing app. Right-click to erase.",
  aiBar:           "Tell FORGE what to change in plain English",
  publishButton:   "Builds your game and creates a shareable link",
  platformPicker:  "Start with Android + Web — fastest path to playing on your phone",
  scoringRules:    "Set how players earn points — no code needed",
};

export function Tooltip({ id, children }: { id: keyof typeof TOOLTIPS; children: React.ReactNode }) {
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(`tooltip_${id}`) === "1"
  );

  if (dismissed) return <>{children}</>;

  return (
    <div className="relative group">
      {children}
      <div className="absolute bottom-full left-0 mb-2 z-50 w-56 bg-gray-800 border border-gray-700 rounded-lg p-3 text-xs text-gray-300 shadow-xl">
        <div className="flex items-start gap-2">
          <span className="text-orange-400 text-base">✦</span>
          <p>{TOOLTIPS[id]}</p>
        </div>
        <button
          onClick={() => { setDismissed(true); localStorage.setItem(`tooltip_${id}`, "1"); }}
          className="mt-2 text-gray-500 hover:text-gray-300 text-xs"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
```

---

## Docs for Agents: README

Write `/README.md` at the repo root:

```markdown
# FORGE — AI Game Platform

Build by describing what you want. Deploy by clicking publish.

## For Platform Builders (Vibe Coders)

This repo is built spec-first. Every major component has an MD file in `/platform-specs/`.
Tell your agent which spec to execute.

### Start Here
1. Read `platform-specs/00-SETUP.md` — sets up the repo and environment
2. Fill in `.env` from `.env.example`
3. Run `./scripts/new-project.sh "My Game Name"` to start a game project
4. Tell your agent: "Read 00-MASTER.md then execute 01-game-design.md"

### Spec File Index
| File | What it builds |
|------|---------------|
| 00-SETUP.md | Repo structure, env vars, module registry |
| 00-MASTER.md | Orchestration guide — read first every time |
| 01-game-design.md | GDD generator from user description |
| 02-asset-pipeline.md | AI image + audio generation |
| 02b-art-intake.md | User-uploaded art processing |
| 03-game-engine.md | Core engine (read this even for specific genres) |
| 03b-platformer-engine.md | Full platformer with physics + tilemap |
| 03c-new-game-reuse.md | Reuse modules from previous games |
| 04-qa-testing.md | Code review + app store compliance |
| 04b-scoring-system.md | Scoring rules UI + ScoringSystem.ts |
| 05-build-deploy.md | Fastlane iOS/Android build pipeline |
| 05b-platform-targeting.md | Platform picker + APK/web export |
| 06-store-publishing.md | Store metadata + screenshots + submission |
| 07-monetization.md | Ads + IAP integration |
| 08-platform-ui.md | Studio UI (main editor screen) |
| 09-backend-api.md | Node.js REST API |
| 10-database.md | PostgreSQL schema + Prisma |
| 11-runner-engine.md | Endless runner engine |
| 12-match3-engine.md | Match-3 engine |
| 13-idle-engine.md | Idle/clicker engine |
| 14-device-compatibility.md | Virtual resolution + safe areas |
| 15-level-editor.md | In-browser level editor component |
| 16-platform-ui-screens.md | Landing, auth, onboarding, game ready, settings |
| 17-analytics.md | Player analytics + dashboard |
| 18-creator-payouts.md | Stripe Connect + revenue share |
| 19-testing-infrastructure.md | Unit tests + Firebase Test Lab |
| 20-hosting-deployment.md | Railway + Vercel + Neon setup |

### For Game Designers

Go to your deployed platform URL, sign up, and click "Build my game".
No code required. Describe your game, upload your art, publish.

## Tech Stack
- Frontend: React + TypeScript + Tailwind (Vite)
- Backend: Node.js + Express
- Database: PostgreSQL + Prisma
- Queue: BullMQ + Redis
- AI: Anthropic Claude API
- Image: fal.ai (FLUX)
- Audio: Suno API
- Mobile: Capacitor (iOS/Android)
- Build: Fastlane + GitHub Actions
- Payments: Stripe + Stripe Connect
- Hosting: Vercel (frontend) + Railway (backend) + Neon (database)
```

---

## Launch Status File

Write `launch-status.json` at repo root:

```json
{
  "version": "1.0.0",
  "launchDate": null,
  "checklist": {
    "technical": false,
    "legal": false,
    "appStoreAccounts": false,
    "business": false
  },
  "specsComplete": {
    "00-SETUP": false,
    "01-game-design": false,
    "02-asset-pipeline": false,
    "02b-art-intake": false,
    "03-game-engine": false,
    "03b-platformer": false,
    "03c-reuse": false,
    "04-qa": false,
    "04b-scoring": false,
    "05-build": false,
    "05b-platform": false,
    "06-publishing": false,
    "07-monetization": false,
    "08-platform-ui": false,
    "09-backend-api": false,
    "10-database": false,
    "11-runner": false,
    "12-match3": false,
    "13-idle": false,
    "14-device-compat": false,
    "15-level-editor": false,
    "16-ui-screens": false,
    "17-analytics": false,
    "18-payouts": false,
    "19-testing": false,
    "20-hosting": false
  }
}
```

Update this file as each spec completes. When all values are `true`, the platform is launch-ready.
