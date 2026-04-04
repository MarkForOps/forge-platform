# AGENT SPEC: QA & Testing Agent
**Agent Name:** qa-agent
**Reads:** `/projects/{project-id}/game/src/` + `gdd.json`
**Writes:** `/projects/{project-id}/qa/report.json`
**Depends On:** 03-game-engine.md complete
**Next Agent:** 05-build-deploy.md (only after QA passes)

---

## Your Job

Review the generated game code for bugs, crashes, balance issues, and App Store compliance problems. You do not run the game — you perform static analysis and logical review. You produce a structured report. If critical issues are found, you fix them directly and document what you changed.

---

## Step 1: Static Code Analysis

Run TypeScript compilation check:

```bash
cd /projects/{project-id}/game
npx tsc --noEmit
```

If there are TypeScript errors, fix ALL of them before continuing. Log every fix.

---

## Step 2: Logic Review Checklist

Review the game source code against each item:

### Game Loop Integrity
- [ ] `requestAnimationFrame` loop has a deltaTime cap (prevents spiral of death if tab loses focus)
- [ ] Game pauses when app goes to background (`visibilitychange` event handled)
- [ ] No `setInterval` or `setTimeout` used for game logic (must use deltaTime)
- [ ] Canvas is cleared each frame before drawing

### Input Handling
- [ ] Touch events call `preventDefault()` to stop page scrolling during gameplay
- [ ] No input accepted while `isAnimating` is true
- [ ] Both touch AND mouse events handled (for testing in browser)

### Win/Lose Conditions
- [ ] Win condition matches `gdd.coreLoop.winCondition`
- [ ] Lose condition matches `gdd.coreLoop.loseCondition`
- [ ] Neither win nor lose can trigger simultaneously
- [ ] Game cannot soft-lock (player always has at least one valid move)
  - For match-3: shuffle board if no moves available
  - For puzzle: verify every level is solvable
  - For runner: procedural generation never creates impossible gaps

### Save System
- [ ] Progress saved to localStorage on level complete
- [ ] Progress saved on app background (`visibilitychange`)
- [ ] Save data version field present (for future migrations)
- [ ] Save data never exceeds 1MB (localStorage limit)
- [ ] If save data is corrupt, game resets gracefully without crashing

### Asset Loading
- [ ] All assets in `manifest.json` are referenced in `AssetLoader.ts`
- [ ] Missing asset gracefully falls back (placeholder, not crash)
- [ ] Assets loaded before game scene starts (BootScene handles this)
- [ ] No hardcoded asset paths — all go through AssetLoader

### Audio
- [ ] Music loops correctly (no gap at loop point)
- [ ] SFX do not stack infinitely (limit concurrent instances)
- [ ] Audio respects system silent mode on iOS
- [ ] Music/SFX volume saved in settings and persisted

### Memory & Performance
- [ ] No event listeners added without corresponding removal
- [ ] No objects created inside the render loop (use object pooling)
- [ ] Images stored once, referenced many times (not reloaded)
- [ ] Particle systems have maximum particle count limits

---

## Step 3: App Store Compliance Check

Review against Apple App Store and Google Play guidelines:

### Content
- [ ] No violent content (blood, gore, realistic weapons)
- [ ] No sexual content or suggestive imagery
- [ ] No user-generated content features without moderation
- [ ] No real money gambling mechanics
- [ ] Age rating in GDD matches actual content (4+, 9+, 12+, 17+)

### Privacy
- [ ] No data collected without disclosure
- [ ] If analytics used: privacy manifest present (iOS requirement)
- [ ] IDFA not accessed (or ATT prompt implemented if it is)
- [ ] No third-party SDKs that collect data without disclosure

### IAP Rules
- [ ] IAP items match what is described in store listing
- [ ] No "pay to skip impossible difficulty" patterns
- [ ] Restore purchases button present in settings
- [ ] IAP cannot break the game if purchase fails

### Technical
- [ ] App does not crash on launch with empty save state
- [ ] App handles being killed and relaunched mid-session
- [ ] No private API usage
- [ ] No `eval()` or dynamic code execution

---

## Step 4: Balance Review

Simulate 10 playthroughs mentally for the first 10 levels:

For **match-3/puzzle:**
- Level 1: Should be completable by anyone in under 2 minutes
- Level 5: Should take 3–5 minutes, 80% of players should win
- Level 10: Should take 5–10 minutes, 50% of players should win
- Check: Does move limit feel fair given objective size?
- Check: Does special tile frequency increase gradually?

For **runner:**
- First 30 seconds: No obstacles or trivial ones
- 60 seconds: Moderate difficulty, clearly avoidable
- 90+ seconds: High speed, requires skill

For **idle:**
- First resource loop completes in under 60 seconds
- Second tier takes under 5 minutes
- Offline progress calculated correctly

---

## Step 5: Fix Critical Issues

Issues are rated:
- **P0 (CRITICAL):** Game crashes, progression blocked, App Store rejection guaranteed
- **P1 (HIGH):** Game works but has major UX problems, likely rejection
- **P2 (MEDIUM):** Cosmetic issues, minor UX problems
- **P3 (LOW):** Suggestions for improvement

**Fix all P0 and P1 issues directly.** Edit the source files, document what changed.
**Log P2 and P3** for the human to review but do not block the pipeline.

---

## Step 6: Write QA Report

Write `/projects/{project-id}/qa/report.json`:

```json
{
  "agent": "qa-agent",
  "timestamp": "<ISO timestamp>",
  "passedChecks": 0,
  "failedChecks": 0,
  "issues": [
    {
      "id": "QA-001",
      "priority": "P0",
      "category": "game-logic",
      "description": "Board can reach state with no valid moves and no shuffle logic",
      "file": "src/mechanics/MatchThreeEngine.ts",
      "line": 142,
      "fix": "Added detectNoMoves() call after every tile removal, triggers shuffleBoard() if true",
      "status": "fixed"
    }
  ],
  "fixesMade": [],
  "appStoreReadiness": {
    "ios": "ready" | "needs-fixes",
    "android": "ready" | "needs-fixes",
    "blockers": []
  },
  "balanceNotes": "",
  "overallStatus": "pass" | "fail",
  "nextAgent": "05-build-deploy.md"
}
```

**Do not write `"overallStatus": "pass"` if any P0 or P1 issues remain unfixed.**
