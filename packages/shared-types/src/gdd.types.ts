/**
 * Shared GDD (Game Design Document) TypeScript types.
 * All pipeline agents import from this file.
 * Spec: platform-specs/01-game-design.md
 */

export type GameGenre =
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

export type ArtStyle =
  | "pixel-art"
  | "cartoon-2d"
  | "flat-minimalist"
  | "watercolor"
  | "hand-drawn"
  | "isometric"
  | "geometric";

export interface MechanicDefinition {
  name: string;
  description: string;
  inputType: "tap" | "swipe" | "drag" | "hold" | "tilt";
  difficulty: "simple" | "moderate" | "complex";
}

export interface ProgressionDefinition {
  type: "level-based" | "score-based" | "time-based" | "unlock-based";
  currencyName: string;
  xpSystem: boolean;
  unlockableMechanics: string[];
}

export interface LevelTemplate {
  boardSize?: { rows: number; cols: number };
  timeLimit?: number;
  moveLimit?: number;
  objectives: string[];
  specialTiles?: string[];
}

export interface CharacterDefinition {
  name: string;
  role: "protagonist" | "guide" | "antagonist" | "npc";
  description: string;
  animationStates: string[];
}

export interface ColorPalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  ui: string;
  name: string;
}

export interface IAPItem {
  id: string;
  name: string;
  type: "consumable" | "non-consumable" | "subscription";
  price: number;
  description: string;
  value: string;
}

export interface AdPlacement {
  trigger: string;
  type: "interstitial" | "rewarded" | "banner";
  frequency: string;
  reward?: string;
}

export interface GDD {
  meta: {
    projectId: string;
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
    createdAt: string;
  };

  coreLoop: {
    primaryVerb: string;
    description: string;
    winCondition: string;
    loseCondition: string;
    feedbackLoop: string;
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
    tutorialLevels: number;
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
    mood: string;
    referenceGames: string[];
    uiStyle: "minimal" | "decorative" | "playful";
  };

  audio: {
    musicMood: string;
    tempoCategory: "slow" | "medium" | "upbeat" | "intense";
    sfxStyle: string;
    hasVoiceover: boolean;
  };

  monetization: {
    primaryModel: "rewarded-ads" | "iap" | "subscription" | "premium";
    secondaryModel?: "rewarded-ads" | "iap" | "cosmetics";
    iapItems: IAPItem[];
    adPlacements: AdPlacement[];
    estimatedARPDAU: number;
  };

  storePresence: {
    shortDescription: string;
    keywords: string[];
    category: string;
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
