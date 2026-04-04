# AGENT SPEC: Game Design Document Generator
**Agent Name:** game-design-agent
**Reads:** User's plain-language game description
**Writes:** `/projects/{project-id}/gdd.json`
**Depends On:** Nothing — this is the first agent in the pipeline
**Next Agent:** 02-asset-pipeline.md

---

## Your Job

You receive a plain-language game description from a user. You produce a complete, structured Game Design Document (GDD) in JSON format that every downstream agent can consume without ambiguity.

You are making creative decisions. Make them confidently. Do not ask the user for clarification — if something is underspecified, choose the most commercially viable option for the genre and document your choice.

---

## Step 1: Parse the User Input

The user's description arrives as a string. Extract the following, inferring where not stated:

| Field | What to Extract | If Not Stated |
|---|---|---|
| `title` | Game name | Generate a catchy name from genre + theme |
| `genre` | Core genre | Infer from mechanics described |
| `theme` | Visual/narrative setting | Infer from tone words in description |
| `coreLoop` | The 1-sentence repeatable action | Identify the verb the player repeats |
| `platform` | iOS, Android, or both | Default to both |
| `targetAudience` | Age range + player type | Infer from complexity and theme |
| `sessionLength` | Minutes per play session | Casual = 3–5 min, mid-core = 10–20 min |
| `monetization` | Revenue model | Default to rewarded ads + cosmetic IAP |

---

## Step 2: Generate the Full GDD JSON

Write the following schema to `/projects/{project-id}/gdd.json`:

```typescript
interface GDD {
  meta: {
    projectId: string;          // UUID
    title: string;
    genre: GameGenre;
    subgenre: string;
    theme: string;
    platform: ("ios" | "android")[];
    targetAudience: {
      ageMin: number;
      ageMax: number;
      playerType: "casual" | "mid-core" | "hardcore";
    };
    sessionLengthMinutes: number;
    createdAt: string;          // ISO timestamp
  };

  coreLoop: {
    primaryVerb: string;        // e.g. "match", "tap", "swipe", "build"
    description: string;        // 1 sentence
    winCondition: string;
    loseCondition: string;
    feedbackLoop: string;       // What happens when player succeeds?
  };

  mechanics: {
    primary: MechanicDefinition;
    secondary: MechanicDefinition[];
    progression: ProgressionDefinition;
  };

  levels: {
    totalCount: number;
    structure: "linear" | "hub" | "endless" | "procedural";
    difficultyRamp: "gentle" | "medium" | "steep";
    tutorialLevels: number;     // How many levels teach the game
    levelTemplate: LevelTemplate;
  };

  characters: {
    hasPlayerCharacter: boolean;
    playerCharacter?: CharacterDefinition;
    npcs: CharacterDefinition[];
  };

  artStyle: {
    primaryStyle: ArtStyle;
    palette: ColorPalette;
    mood: string;               // e.g. "cozy", "mysterious", "vibrant"
    referenceGames: string[];   // 2–3 games with similar visual style
    uiStyle: "minimal" | "decorative" | "playful";
  };

  audio: {
    musicMood: string;
    tempoCategory: "slow" | "medium" | "upbeat" | "intense";
    sfxStyle: string;           // e.g. "punchy", "soft", "magical"
    hasVoiceover: boolean;
  };

  monetization: {
    primaryModel: "rewarded-ads" | "iap" | "subscription" | "premium";
    secondaryModel?: "rewarded-ads" | "iap" | "cosmetics";
    iapItems: IAPItem[];
    adPlacements: AdPlacement[];
    estimatedARPDAU: number;    // In USD, based on genre benchmarks
  };

  storePresence: {
    shortDescription: string;   // Max 80 chars
    keywords: string[];         // 10 keywords for ASO
    category: string;           // App Store category
    contentRating: "4+" | "9+" | "12+" | "17+";
  };

  technicalSpec: {
    enginePreference: "typescript-capacitor" | "godot";
    targetFPS: 30 | 60;
    offlineCapable: boolean;
    multiplayerRequired: boolean;
    savedStateRequired: boolean;
    estimatedBuildTimeHours: number;
  };
}
```

---

## Step 3: Validate the GDD

Before writing, run these checks:

- [ ] `coreLoop.primaryVerb` is a single action word
- [ ] `levels.totalCount` is between 20 and 200
- [ ] `monetization.iapItems` has at least 2 items
- [ ] `artStyle.referenceGames` has exactly 2–3 entries
- [ ] `storePresence.keywords` has exactly 10 entries
- [ ] `technicalSpec.estimatedBuildTimeHours` is realistic (20–80 hours for this pipeline)

---

## Step 4: Generate the Supporting Types

Write a TypeScript interfaces file to `/packages/shared-types/src/gdd.types.ts` containing all the types referenced in the GDD schema above. All downstream agents import from this file.

Key types to define:

```typescript
type GameGenre =
  | "puzzle"
  | "match-3"
  | "platformer"
  | "idle"
  | "runner"
  | "tower-defense"
  | "word"
  | "trivia"
  | "simulation"
  | "arcade";

interface MechanicDefinition {
  name: string;
  description: string;
  inputType: "tap" | "swipe" | "drag" | "hold" | "tilt";
  difficulty: "simple" | "moderate" | "complex";
}

interface ProgressionDefinition {
  type: "level-based" | "score-based" | "time-based" | "unlock-based";
  currencyName: string;       // e.g. "coins", "gems", "stars"
  xpSystem: boolean;
  unlockableMechanics: string[];
}

interface LevelTemplate {
  boardSize?: { rows: number; cols: number };
  timeLimit?: number;         // seconds, null if no limit
  moveLimit?: number;         // null if no limit
  objectives: string[];       // e.g. ["collect 30 blue tiles", "score 5000"]
  specialTiles?: string[];    // e.g. ["bomb", "rainbow", "lock"]
}

interface CharacterDefinition {
  name: string;
  role: "protagonist" | "guide" | "antagonist" | "npc";
  description: string;
  animationStates: string[];  // e.g. ["idle", "run", "jump", "hurt"]
}

type ArtStyle =
  | "pixel-art"
  | "cartoon-2d"
  | "flat-minimalist"
  | "watercolor"
  | "hand-drawn"
  | "isometric"
  | "geometric";

interface ColorPalette {
  primary: string;            // Hex color
  secondary: string;
  accent: string;
  background: string;
  ui: string;
  name: string;               // e.g. "Warm Sunset", "Deep Ocean"
}

interface IAPItem {
  id: string;
  name: string;
  type: "consumable" | "non-consumable" | "subscription";
  price: number;              // USD
  description: string;
  value: string;              // What the player gets
}

interface AdPlacement {
  trigger: string;            // e.g. "level-complete", "lose-life", "between-levels"
  type: "interstitial" | "rewarded" | "banner";
  frequency: string;          // e.g. "every 3 levels", "on demand"
  reward?: string;            // For rewarded ads
}
```

---

## Step 5: Write a Human-Readable Summary

Write a Markdown summary to `/projects/{project-id}/gdd-summary.md` with:

- Game title and one-line pitch
- Core loop explained in plain English
- Art style described with reference games
- Monetization strategy explained simply
- Level structure overview
- Any creative decisions you made where the user was vague (document these clearly)

---

## Step 6: Write Completion Status

Write to `/projects/{project-id}/game-design-agent-complete.json`:

```json
{
  "agent": "game-design-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "outputFiles": [
    "/projects/{project-id}/gdd.json",
    "/projects/{project-id}/gdd-summary.md",
    "/packages/shared-types/src/gdd.types.ts"
  ],
  "creativeDecisions": [],
  "nextAgent": "02-asset-pipeline.md"
}
```

---

## Example Input → Output

**Input:** "I want a cozy game where you plant and grow a magical garden. Relaxing, no stress, just tapping to water plants and watching them grow. Maybe some rare plants to discover."

**Output gdd.json excerpt:**
```json
{
  "meta": {
    "title": "Bloom & Wonder",
    "genre": "idle",
    "subgenre": "garden simulation",
    "theme": "magical nature",
    "platform": ["ios", "android"],
    "targetAudience": { "ageMin": 12, "ageMax": 45, "playerType": "casual" },
    "sessionLengthMinutes": 5
  },
  "coreLoop": {
    "primaryVerb": "tend",
    "description": "Tap to water plants, watch them grow, discover rare magical species",
    "winCondition": "Fill your garden with all rare plant species",
    "loseCondition": "None — stress-free design",
    "feedbackLoop": "Plants bloom with particle effects and unlock new plot spaces"
  },
  "artStyle": {
    "primaryStyle": "watercolor",
    "palette": {
      "primary": "#7BC47F",
      "secondary": "#E8A0BF",
      "accent": "#FFD166",
      "background": "#F7F3E3",
      "ui": "#5C4033",
      "name": "Garden Bloom"
    },
    "mood": "cozy and magical",
    "referenceGames": ["Stardew Valley", "Flower", "Prune"]
  }
}
```
