# AGENT SPEC: Accessibility
**Agent Name:** accessibility-agent
**Reads:** `gdd.json` + existing game source + platform UI source
**Writes:** Accessibility layer across game engine and platform UI
**Depends On:** 03-game-engine.md, 08-platform-ui.md complete

---

## What This Builds

- Color blind modes (3 types, affects ~8% of male players)
- Reduced motion setting (vestibular disorders, ~35% of population bothered by parallax)
- Text size options for platform UI
- High contrast mode for UI
- Controller / keyboard navigation for platform UI
- Screen reader labels for platform UI (ARIA)
- Haptic feedback patterns (Android)

---

## Step 1: Accessibility Settings Store

Write `projects/{project-id}/game/src/engine/AccessibilitySettings.ts`:

```typescript
const KEY = "forge_a11y";

export interface A11ySettings {
  colorBlindMode: "none" | "protanopia" | "deuteranopia" | "tritanopia";
  reducedMotion: boolean;        // Disable parallax, screen shake, flash
  highContrast: boolean;         // Increase UI element contrast
  largeText: boolean;            // Increase HUD text size
  hapticFeedback: boolean;       // Vibration on collect, hurt, win
  subtitles: boolean;            // Show text for audio cues (future)
}

export const DEFAULT_A11Y: A11ySettings = {
  colorBlindMode: "none",
  reducedMotion: false,
  highContrast: false,
  largeText: false,
  hapticFeedback: true,
  subtitles: false,
};

export class AccessibilitySettings {
  static get(): A11ySettings {
    try {
      const stored = localStorage.getItem(KEY);
      return stored ? { ...DEFAULT_A11Y, ...JSON.parse(stored) } : DEFAULT_A11Y;
    } catch { return DEFAULT_A11Y; }
  }

  static set(settings: Partial<A11ySettings>): void {
    const current = this.get();
    localStorage.setItem(KEY, JSON.stringify({ ...current, ...settings }));
    // Apply immediately without reload
    this.apply({ ...current, ...settings });
  }

  /** Apply settings to the game canvas and document */
  static apply(settings: A11ySettings): void {
    // Color blind filter via CSS on the canvas element
    const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
    if (canvas) {
      canvas.style.filter = this.getColorBlindFilter(settings.colorBlindMode);
    }
    // Reduced motion — set CSS variable that animations check
    document.documentElement.style.setProperty(
      "--reduced-motion", settings.reducedMotion ? "1" : "0"
    );
    // High contrast
    document.documentElement.classList.toggle("high-contrast", settings.highContrast);
    // Large text
    document.documentElement.classList.toggle("large-text", settings.largeText);
  }

  private static getColorBlindFilter(mode: A11ySettings["colorBlindMode"]): string {
    // SVG color matrix filters for each color blindness type
    const filters: Record<string, string> = {
      none: "none",
      // Protanopia: red-blind — shift red channel toward green
      protanopia: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><filter id='p'><feColorMatrix type='matrix' values='0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0'/></filter></svg>#p")`,
      // Deuteranopia: green-blind — shift green channel toward red
      deuteranopia: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><filter id='d'><feColorMatrix type='matrix' values='0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0'/></filter></svg>#d")`,
      // Tritanopia: blue-blind — shift blue toward red/green
      tritanopia: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><filter id='t'><feColorMatrix type='matrix' values='0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0 0.475 0.525 0 0 0 0 1 0'/></filter></svg>#t")`,
    };
    return filters[mode] ?? "none";
  }
}
```

---

## Step 2: Reduced Motion in Game Engine

Modify `PlatformerEngine.ts` and `RunnerEngine.ts` — check reduced motion before applying:

```typescript
import { AccessibilitySettings } from "../engine/AccessibilitySettings";

// Before rendering parallax layers:
const a11y = AccessibilitySettings.get();

// Skip parallax if reduced motion
if (!a11y.reducedMotion) {
  for (const layer of this.parallaxLayers) {
    // ... normal parallax render
  }
} else {
  // Render background at fixed position
  const img = assets.get("background-layer-1");
  if (img) ctx.drawImage(img, 0, 0, canvasW, canvasH);
}

// Skip screen shake on hurt if reduced motion
if (!a11y.reducedMotion && this.screenShakeFrames > 0) {
  ctx.translate(
    (Math.random() - 0.5) * 8,
    (Math.random() - 0.5) * 8
  );
  this.screenShakeFrames--;
}
```

---

## Step 3: Haptic Feedback

Write `projects/{project-id}/game/src/engine/Haptics.ts`:

```typescript
/**
 * Haptic feedback patterns for Android (iOS has more restrictions).
 * Each pattern is tuned to reinforce the game action it accompanies.
 * Patterns are short — haptics should enhance feel, not annoy.
 */
export class Haptics {
  private static enabled = true;

  static setEnabled(enabled: boolean): void { this.enabled = enabled; }

  /** Short tap — collecting an item */
  static collect(): void {
    if (!this.enabled || !navigator.vibrate) return;
    navigator.vibrate(15);
  }

  /** Double tap — combo or special event */
  static combo(): void {
    if (!this.enabled || !navigator.vibrate) return;
    navigator.vibrate([15, 30, 25]);
  }

  /** Strong thud — landing from a high jump */
  static land(): void {
    if (!this.enabled || !navigator.vibrate) return;
    navigator.vibrate(30);
  }

  /** Sharp jolt — player hurt */
  static hurt(): void {
    if (!this.enabled || !navigator.vibrate) return;
    navigator.vibrate([50, 20, 30]);
  }

  /** Celebratory pattern — level complete */
  static win(): void {
    if (!this.enabled || !navigator.vibrate) return;
    navigator.vibrate([30, 50, 30, 50, 60]);
  }

  /** Failure pattern — level failed */
  static fail(): void {
    if (!this.enabled || !navigator.vibrate) return;
    navigator.vibrate([80, 30, 40]);
  }
}
```

Wire into game events:
```typescript
// In checkCollectibles(): Haptics.collect();
// In hurtPlayer(): Haptics.hurt();
// In handleLevelComplete(): Haptics.win();
// In landing detection (vy was negative, now onGround): Haptics.land();
```

---

## Step 4: Accessibility Settings UI in Game

Add Accessibility tab to `SettingsScene.ts`:

```typescript
renderAccessibilitySettings(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const a11y = AccessibilitySettings.get();
  const items = [
    {
      label: "Color Blind Mode",
      type: "cycle",
      value: a11y.colorBlindMode,
      options: ["none", "protanopia", "deuteranopia", "tritanopia"],
      labels: ["Off", "Red-blind", "Green-blind", "Blue-blind"],
      onChange: (v: string) => AccessibilitySettings.set({ colorBlindMode: v as any }),
    },
    {
      label: "Reduce Motion",
      type: "toggle",
      value: a11y.reducedMotion,
      description: "Disables parallax and screen shake",
      onChange: (v: boolean) => AccessibilitySettings.set({ reducedMotion: v }),
    },
    {
      label: "Haptic Feedback",
      type: "toggle",
      value: a11y.hapticFeedback,
      description: "Vibration on collect, hurt, and win",
      onChange: (v: boolean) => {
        AccessibilitySettings.set({ hapticFeedback: v });
        Haptics.setEnabled(v);
      },
    },
    {
      label: "Large Text",
      type: "toggle",
      value: a11y.largeText,
      description: "Increases HUD text size",
      onChange: (v: boolean) => AccessibilitySettings.set({ largeText: v }),
    },
  ];
  // Render as toggle list — same pattern as other settings
}
```

---

## Step 5: Platform UI Accessibility (ARIA + Keyboard)

Add to `apps/web/src/components/` — a global accessibility wrapper:

```typescript
// Add to all interactive elements in the platform UI:

// Buttons — always have aria-label when icon-only
// <button aria-label="Delete game" onClick={handleDelete}>🗑️</button>

// Images — always have alt text
// <img alt="Fox character sprite sheet" src={...} />

// Form fields — always have labels
// <label htmlFor="game-description">Game description</label>
// <textarea id="game-description" ... />

// Live regions — announce async status changes
// <div aria-live="polite" aria-atomic="true">{buildStatus}</div>

// Focus management — trap focus in modals
// import { FocusTrap } from './FocusTrap';
// <FocusTrap active={modalOpen}><Modal /></FocusTrap>

// Skip link — keyboard users can skip nav
// Add as first element in App.tsx:
// <a href="#main-content" className="sr-only focus:not-sr-only">
//   Skip to main content
// </a>
```

Write `apps/web/src/styles/accessibility.css`:

```css
/* Screen reader only — visually hidden but accessible */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* High contrast mode */
.high-contrast {
  --color-border: rgba(255,255,255,0.6);
  filter: contrast(1.2);
}

/* Large text mode */
.large-text {
  font-size: 110%;
}

/* Reduced motion — disable CSS animations for users who prefer it */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}

/* Focus rings — always visible, not just on mouse */
:focus-visible {
  outline: 2px solid #ff5c35;
  outline-offset: 2px;
  border-radius: 4px;
}
```

---

## Completion Status

Write `accessibility-agent-complete.json`:

```json
{
  "agent": "accessibility-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "featuresAdded": [
    "Color blind modes (protanopia, deuteranopia, tritanopia) via CSS SVG filters",
    "Reduced motion — disables parallax and screen shake",
    "Haptic feedback with tuned patterns per game event",
    "Large text mode",
    "High contrast mode",
    "ARIA labels on platform UI",
    "Keyboard navigation support",
    "CSS prefers-reduced-motion media query"
  ],
  "wcagTarget": "WCAG 2.1 AA",
  "colorBlindCoverage": "covers 99% of color blind types"
}
```
