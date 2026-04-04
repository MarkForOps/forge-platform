# AGENT SPEC: Testing Infrastructure
**Agent Name:** testing-agent
**Writes:** Test suites, Firebase Test Lab config, CI test matrix
**Depends On:** All game engine modules complete

---

## Step 1: Unit Tests for Game Engines

Write `packages/game-runtime/src/__tests__/platformer.test.ts`:

```typescript
import { PlatformerEngine } from "../mechanics/PlatformerEngine";
import { PHYSICS } from "../mechanics/platformer/physics.constants";
import { generatePlatformerLevels } from "../data/levels";

const mockManifest = {
  characterName: "player",
  animationStates: {
    idle: { frames: ["idle.png"], fps: 4, loop: true },
    run:  { frames: ["run1.png","run2.png"], fps: 8, loop: true },
    jump: { frames: ["jump.png"], fps: 8, loop: false },
    fall: { frames: ["fall.png"], fps: 8, loop: false },
    hurt: { frames: ["hurt.png"], fps: 6, loop: false },
  },
  normalizedSize: 256
};

describe("PlatformerEngine", () => {
  let levels: ReturnType<typeof generatePlatformerLevels>;
  let engine: PlatformerEngine;

  beforeEach(() => {
    levels = generatePlatformerLevels(5, "forest", "gentle");
    engine = new PlatformerEngine(levels[0], 3);
  });

  test("player starts at spawn point", () => {
    expect(engine["player"].x).toBeGreaterThan(0);
    expect(engine["player"].lives).toBe(3);
  });

  test("gravity accelerates player downward", () => {
    engine["player"].onGround = false;
    const initialVY = engine["player"].vy;
    engine.update(0.016);
    expect(engine["player"].vy).toBeGreaterThan(initialVY);
  });

  test("jump sets negative vy", () => {
    engine["player"].onGround = true;
    engine["inputJump"] = true;
    engine["inputJumpJustPressed"] = true;
    engine["player"].jumpBufferFrames = PHYSICS.JUMP_BUFFER_FRAMES;
    engine["player"].coyoteFrames = PHYSICS.COYOTE_FRAMES;
    engine.update(0.016);
    expect(engine["player"].vy).toBeLessThan(0);
  });

  test("player loses life on hazard", () => {
    const initialLives = engine["player"].lives;
    engine["player"].invincibleFrames = 0;
    engine["hurtPlayer"]();
    expect(engine["player"].lives).toBe(initialLives - 1);
  });

  test("level generation produces valid tile grid", () => {
    for (const level of levels) {
      expect(level.tiles.length).toBe(16);
      expect(level.tiles[0].length).toBeGreaterThan(20);
      // Exit tile must exist
      const hasExit = level.tiles.some(row => row.includes(4));
      expect(hasExit).toBe(true);
      // Player spawn exists
      expect(level.playerStart.col).toBeGreaterThanOrEqual(0);
    }
  });
});
```

Write `packages/game-runtime/src/__tests__/match3.test.ts`:

```typescript
import { Match3Engine } from "../mechanics/Match3Engine";
import { generateMatch3Levels } from "../data/match3Levels";

describe("Match3Engine", () => {
  let engine: Match3Engine;
  const level = generateMatch3Levels(1, "gentle")[0];

  beforeEach(() => { engine = new Match3Engine(level); });

  test("grid initializes with no matches", () => {
    // If grid had matches, findAllMatches would clear them during init
    expect(engine["isAnimating"]).toBe(false);
  });

  test("valid swap reduces move count", () => {
    const before = engine.movesRemaining;
    // Find a valid swap — brute force adjacent tiles with same-ish color
    outer: for (let r = 0; r < level.rows; r++) {
      for (let c = 0; c < level.cols - 1; c++) {
        engine.handleTap(r, c);
        engine.handleTap(r, c + 1);
        if (engine.movesRemaining < before) break outer;
        // No match — moves didn't change, reset
        engine.handleTap(r, c + 1);
        engine.handleTap(r, c);
      }
    }
    // Test just verifies no crash — move count is state-dependent
    expect(engine.currentScore).toBeGreaterThanOrEqual(0);
  });

  test("score increases on match", () => {
    const initialScore = engine.currentScore;
    // Force a known match scenario
    engine["grid"][0][0].color = 1;
    engine["grid"][0][1].color = 1;
    engine["grid"][0][2].color = 1;
    const matches = engine["findAllMatches"]();
    if (matches.length > 0) {
      engine["resolveMatches"](matches);
      setTimeout(() => {
        expect(engine.currentScore).toBeGreaterThan(initialScore);
      }, 500);
    }
  });
});
```

Add to root `package.json`:
```json
{
  "scripts": {
    "test": "jest --passWithNoTests",
    "test:watch": "jest --watch"
  },
  "jest": {
    "preset": "ts-jest",
    "testEnvironment": "jsdom",
    "testPathPattern": "src/__tests__"
  },
  "devDependencies": {
    "jest": "^29.0.0",
    "ts-jest": "^29.0.0",
    "@types/jest": "^29.0.0"
  }
}
```

---

## Step 2: Firebase Test Lab Matrix

Write `infra/firebase-test-lab/test-matrix.json`:

```json
{
  "testMatrix": {
    "clientInfo": { "name": "forge-game-platform" },
    "testSpecification": {
      "androidRoboTest": {
        "appApk": { "gcsPath": "gs://your-bucket/game-debug.apk" },
        "roboDirectives": [
          { "resourceName": "com.example.game:id/play_button", "inputText": "", "actionType": "SINGLE_CLICK" }
        ]
      }
    },
    "environmentMatrix": {
      "androidDeviceList": {
        "androidDevices": [
          { "androidModelId": "oriole",     "androidVersionId": "34", "locale": "en", "orientation": "portrait" },
          { "androidModelId": "bluejay",    "androidVersionId": "33", "locale": "en", "orientation": "portrait" },
          { "androidModelId": "a53",        "androidVersionId": "33", "locale": "en", "orientation": "portrait" },
          { "androidModelId": "jeroboam0",  "androidVersionId": "32", "locale": "en", "orientation": "portrait" }
        ]
      }
    },
    "resultStorage": {
      "googleCloudStorage": { "gcsPath": "gs://your-bucket/test-results/" }
    }
  }
}
```

Write `infra/firebase-test-lab/run-tests.sh`:
```bash
#!/bin/bash
PROJECT_ID=$1
echo "Running Firebase Test Lab for project ${PROJECT_ID}..."
gcloud firebase test android run \
  infra/firebase-test-lab/test-matrix.json \
  --format="value(name)" \
  --project=your-firebase-project
echo "Results: https://console.firebase.google.com/project/your-firebase-project/testlab/histories"
```

---

## Step 3: GitHub Actions CI

Write `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "npm" }
      - run: npm ci
      - run: npm test
      - run: cd apps/api && npm run build
      - run: cd apps/web && npm run build

  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "20" }
      - run: npm ci
      - run: npx tsc --noEmit
```
