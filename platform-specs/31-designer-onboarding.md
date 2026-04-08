# AGENT SPEC: Designer Onboarding — First-Time Platform Experience
**Agent Name:** designer-onboarding-agent
**Reads:** `apps/web/src/` existing platform UI
**Writes:** Onboarding flow, empty states, contextual tooltips, sample game
**Depends On:** 16-platform-ui-screens.md complete

---

## The Problem

A new designer signs up and lands on an empty dashboard.
No games. No guidance. No sense of what to do first.
Most will leave within 60 seconds.

This spec adds the guided first-time experience that converts
signups into active creators.

---

## Step 1: Onboarding State Tracker

Write `apps/web/src/hooks/useOnboarding.ts`:

```typescript
const ONBOARDING_KEY = "forge_onboarding_v1";

export type OnboardingStep =
  | "welcome"
  | "describe-game"
  | "choose-genre"
  | "add-art"
  | "first-build"
  | "play-test"
  | "complete";

interface OnboardingState {
  started: boolean;
  currentStep: OnboardingStep;
  completedSteps: OnboardingStep[];
  skipped: boolean;
  startedAt: string;
}

export function useOnboarding() {
  const [state, setState] = useState<OnboardingState>(() => {
    try {
      const stored = localStorage.getItem(ONBOARDING_KEY);
      return stored ? JSON.parse(stored) : {
        started: false,
        currentStep: "welcome",
        completedSteps: [],
        skipped: false,
        startedAt: new Date().toISOString(),
      };
    } catch {
      return {
        started: false, currentStep: "welcome",
        completedSteps: [], skipped: false,
        startedAt: new Date().toISOString(),
      };
    }
  });

  const advance = (step: OnboardingStep) => {
    const next: OnboardingState = {
      ...state,
      started: true,
      currentStep: step,
      completedSteps: [...state.completedSteps, state.currentStep],
    };
    setState(next);
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(next));
  };

  const skip = () => {
    const next = { ...state, skipped: true };
    setState(next);
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(next));
  };

  const complete = () => advance("complete");

  const isComplete = state.currentStep === "complete" || state.skipped;
  const isFirstVisit = !state.started;

  return { state, advance, skip, complete, isComplete, isFirstVisit };
}
```

---

## Step 2: Welcome Modal

Add to `apps/web/src/components/onboarding/WelcomeModal.tsx`:

```tsx
export function WelcomeModal({ onStart, onSkip }: {
  onStart: () => void;
  onSkip: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center
                    justify-center z-50 p-6">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl
                      p-8 max-w-md w-full text-center">
        <div className="text-6xl mb-4">🎮</div>
        <h2 className="text-2xl font-bold mb-3">
          Welcome to FORGE
        </h2>
        <p className="text-gray-400 text-sm leading-relaxed mb-6">
          Let's make your first game in about 5 minutes.
          You describe it, we build it.
          No code. No team. No experience needed.
        </p>

        {/* 3-step preview */}
        <div className="flex gap-3 mb-8">
          {[
            { icon: "💬", label: "Describe it" },
            { icon: "⚡", label: "We build it" },
            { icon: "📱", label: "You play it" },
          ].map(s => (
            <div key={s.label}
              className="flex-1 bg-gray-800 rounded-xl p-3 text-center">
              <div className="text-2xl mb-1">{s.icon}</div>
              <div className="text-xs text-gray-400">{s.label}</div>
            </div>
          ))}
        </div>

        <button
          onClick={onStart}
          className="w-full bg-orange-500 hover:bg-orange-400
                     text-white py-4 rounded-xl font-bold text-lg mb-3">
          Build my first game →
        </button>
        <button
          onClick={onSkip}
          className="text-gray-500 hover:text-gray-300 text-sm">
          Skip intro — take me to the dashboard
        </button>
      </div>
    </div>
  );
}
```

---

## Step 3: Contextual Empty States

Replace blank dashboard with helpful empty states.

Write `apps/web/src/components/onboarding/EmptyDashboard.tsx`:

```tsx
export function EmptyDashboard({ onCreateGame }: { onCreateGame: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center
                    min-h-[60vh] text-center p-8">
      {/* Illustration — simple SVG fox */}
      <div className="w-32 h-32 bg-gray-800 rounded-full
                      flex items-center justify-center text-6xl mb-6">
        🦊
      </div>

      <h2 className="text-2xl font-bold mb-3">
        Your first game is waiting
      </h2>
      <p className="text-gray-400 text-sm max-w-sm leading-relaxed mb-8">
        Tell FORGE what kind of game you want to make.
        One sentence is enough — the AI handles the rest.
      </p>

      {/* Example prompts to spark ideas */}
      <div className="space-y-2 mb-8 w-full max-w-sm">
        <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">
          Try one of these:
        </p>
        {[
          "A fox that runs through a forest collecting acorns",
          "A match-3 puzzle game with a space theme",
          "An idle farm where you grow magical crops",
        ].map(prompt => (
          <button
            key={prompt}
            onClick={onCreateGame}
            className="w-full text-left px-4 py-3 bg-gray-800
                       hover:bg-gray-700 border border-gray-700
                       hover:border-gray-600 rounded-xl text-sm
                       text-gray-300 transition-colors"
          >
            "{prompt}"
          </button>
        ))}
      </div>

      <button
        onClick={onCreateGame}
        className="bg-orange-500 hover:bg-orange-400 text-white
                   px-8 py-4 rounded-xl font-bold text-lg"
      >
        Start building →
      </button>
    </div>
  );
}
```

---

## Step 4: Step-by-Step Progress Bar

Show designers where they are in the creation process.

Write `apps/web/src/components/onboarding/CreationProgress.tsx`:

```tsx
const STEPS = [
  { id: "describe",  label: "Describe",  icon: "💬" },
  { id: "building",  label: "Building",  icon: "⚡" },
  { id: "preview",   label: "Preview",   icon: "👁" },
  { id: "customize", label: "Customize", icon: "🎨" },
  { id: "publish",   label: "Publish",   icon: "🚀" },
];

export function CreationProgress({
  currentStep,
}: {
  currentStep: typeof STEPS[number]["id"];
}) {
  const currentIdx = STEPS.findIndex(s => s.id === currentStep);

  return (
    <div className="flex items-center gap-0 w-full max-w-2xl mx-auto">
      {STEPS.map((step, i) => {
        const done = i < currentIdx;
        const active = i === currentIdx;

        return (
          <div key={step.id} className="flex items-center flex-1">
            {/* Step circle */}
            <div className="flex flex-col items-center">
              <div className={`w-10 h-10 rounded-full flex items-center
                              justify-center text-sm font-bold transition-all
                              ${done ? "bg-green-600 text-white" :
                                active ? "bg-orange-500 text-white" :
                                "bg-gray-800 text-gray-500"}`}>
                {done ? "✓" : step.icon}
              </div>
              <span className={`text-xs mt-1 transition-colors
                               ${active ? "text-orange-400" :
                                 done ? "text-green-400" :
                                 "text-gray-600"}`}>
                {step.label}
              </span>
            </div>
            {/* Connector line */}
            {i < STEPS.length - 1 && (
              <div className={`h-0.5 flex-1 mx-1 transition-colors
                              ${done ? "bg-green-600" : "bg-gray-800"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
```

---

## Step 5: Inline Help Tooltips

Write `apps/web/src/components/onboarding/InlineHelp.tsx`:

```tsx
const HELP_CONTENT: Record<string, { title: string; body: string; link?: string }> = {
  "game-description": {
    title: "What makes a good description?",
    body: "Be specific about the main character, the core action, and the feel. 'A cozy platformer with a fox' is better than 'a platformer game'.",
  },
  "art-upload": {
    title: "What art files work best?",
    body: "PNG with transparent background is ideal. Sprite sheets work too — FORGE will slice them automatically. Any size is fine.",
  },
  "platform-choice": {
    title: "Which platform should I choose?",
    body: "Start with Web + Android. Web lets anyone play your link instantly. Android gives you a real app on your phone within minutes.",
  },
  "scoring-rules": {
    title: "How do scoring rules work?",
    body: "Set how many points each collectible is worth and what score earns 1, 2, or 3 stars per level. Players see these as goals.",
  },
  "ai-credits": {
    title: "What are AI credits?",
    body: "Credits are used for AI-powered features: generating art, creating music, writing level designs, and building the game. Free plan includes 25/month.",
    link: "/pricing",
  },
};

export function InlineHelp({ topic }: { topic: keyof typeof HELP_CONTENT }) {
  const [open, setOpen] = useState(false);
  const help = HELP_CONTENT[topic];
  if (!help) return null;

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-4 h-4 rounded-full bg-gray-700 hover:bg-gray-600
                   text-gray-400 text-xs flex items-center justify-center
                   transition-colors"
        aria-label={`Help: ${help.title}`}
      >
        ?
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-6 top-0 z-50 w-64
                          bg-gray-800 border border-gray-700
                          rounded-xl p-4 shadow-xl">
            <p className="font-semibold text-sm mb-2">{help.title}</p>
            <p className="text-gray-400 text-xs leading-relaxed">{help.body}</p>
            {help.link && (
              <a href={help.link}
                className="text-orange-400 text-xs hover:text-orange-300 mt-2 block">
                Learn more →
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
```

---

## Step 6: Sample Game (Playable Demo)

Add a pre-built sample game to the dashboard so new designers
can explore a finished result before building their own.

Write `apps/api/src/seeds/sampleGame.ts`:

```typescript
/**
 * Seeds a sample game into a new user's account.
 * Runs once on first login.
 * The sample game is a pre-built platformer with all features enabled.
 * Designers can play it, examine the settings, and clone it as a starting point.
 */
export async function seedSampleGame(userId: string): Promise<void> {
  const existing = await prisma.project.count({ where: { userId } });
  if (existing > 0) return; // Don't seed if user already has games

  await prisma.project.create({
    data: {
      userId,
      title: "Sample: Fox Forest Run",
      description: "A 2D platformer where a fox runs through an autumn forest.",
      genre: "platformer",
      status: "SAMPLE",          // Special status — shown with "Sample" badge
      platforms: ["web"],
      isExample: true,
      webPlayUrl: "https://play.yourplatform.com/sample-fox-forest",
    }
  });
}
```

---

## Completion Status

Write `designer-onboarding-agent-complete.json`:

```json
{
  "agent": "designer-onboarding-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "componentsBuilt": [
    "WelcomeModal",
    "EmptyDashboard",
    "CreationProgress",
    "InlineHelp",
    "useOnboarding hook"
  ],
  "sampleGameSeeded": true,
  "onboardingSteps": [
    "welcome", "describe-game", "choose-genre",
    "add-art", "first-build", "play-test", "complete"
  ]
}
```
