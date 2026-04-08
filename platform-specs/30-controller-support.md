# AGENT SPEC: Controller & Keyboard Support
**Agent Name:** controller-agent
**Reads:** existing game engine source + `gdd.json`
**Writes:** GamepadManager, keyboard rebinding, controller UI indicators
**Depends On:** 03-game-engine.md + genre engine complete

---

## What This Builds

- Bluetooth gamepad support (Xbox, PlayStation, generic) via Gamepad API
- Full keyboard support for desktop builds (Electron)
- Key rebinding UI
- On-screen button prompts that switch between touch/keyboard/gamepad icons
- Controller detection and auto-switching

---

## Step 1: GamepadManager

Write `projects/{project-id}/game/src/engine/GamepadManager.ts`:

```typescript
export type InputDevice = "touch" | "keyboard" | "gamepad";

export interface GamepadState {
  connected: boolean;
  id: string;
  // Buttons
  jump: boolean;
  slide: boolean;
  pause: boolean;
  confirm: boolean;
  cancel: boolean;
  // Axes
  moveX: number;    // -1 to 1
  moveY: number;
}

/**
 * Polls the Gamepad API each frame.
 * Works with Xbox, PlayStation, and most generic Bluetooth controllers.
 * Button mapping uses the standard gamepad layout.
 *
 * Standard layout button indices:
 * 0 = A/Cross (jump/confirm)
 * 1 = B/Circle (cancel/back)
 * 2 = X/Square
 * 3 = Y/Triangle
 * 8 = Select/Share
 * 9 = Start/Options (pause)
 * Axis 0 = Left stick X
 * Axis 1 = Left stick Y
 */
export class GamepadManager {
  private gamepadIndex: number | null = null;
  private prevState: Partial<GamepadState> = {};
  private currentDevice: InputDevice = "touch";
  private onDeviceChange?: (device: InputDevice) => void;

  constructor(onDeviceChange?: (device: InputDevice) => void) {
    this.onDeviceChange = onDeviceChange;

    window.addEventListener("gamepadconnected", (e) => {
      this.gamepadIndex = e.gamepad.index;
      this.setDevice("gamepad");
      console.log(`Gamepad connected: ${e.gamepad.id}`);
    });

    window.addEventListener("gamepaddisconnected", () => {
      this.gamepadIndex = null;
      this.setDevice("touch");
    });

    // Detect keyboard use
    window.addEventListener("keydown", () => {
      if (this.currentDevice !== "keyboard") this.setDevice("keyboard");
    });
  }

  private setDevice(device: InputDevice): void {
    if (this.currentDevice === device) return;
    this.currentDevice = device;
    this.onDeviceChange?.(device);
  }

  /** Call every frame — returns current gamepad state */
  poll(): GamepadState {
    if (this.gamepadIndex === null) {
      return this.emptyState();
    }

    const gamepads = navigator.getGamepads();
    const gp = gamepads[this.gamepadIndex];
    if (!gp) return this.emptyState();

    const DEADZONE = 0.15;
    const axisX = Math.abs(gp.axes[0]) > DEADZONE ? gp.axes[0] : 0;

    const state: GamepadState = {
      connected: true,
      id: gp.id,
      jump:    gp.buttons[0]?.pressed ?? false,
      slide:   gp.buttons[1]?.pressed ?? false,
      pause:   gp.buttons[9]?.pressed ?? false,
      confirm: gp.buttons[0]?.pressed ?? false,
      cancel:  gp.buttons[1]?.pressed ?? false,
      moveX:   axisX,
      moveY:   Math.abs(gp.axes[1]) > DEADZONE ? gp.axes[1] : 0,
    };

    // D-pad also drives movement
    if (gp.buttons[14]?.pressed) state.moveX = -1;
    if (gp.buttons[15]?.pressed) state.moveX = 1;

    this.prevState = state;
    return state;
  }

  /** Returns true only on the frame the button was first pressed */
  justPressed(button: keyof GamepadState, current: GamepadState): boolean {
    return !!(current[button]) && !this.prevState[button];
  }

  private emptyState(): GamepadState {
    return {
      connected: false, id: "",
      jump: false, slide: false, pause: false, confirm: false, cancel: false,
      moveX: 0, moveY: 0,
    };
  }

  get device(): InputDevice { return this.currentDevice; }
  get isConnected(): boolean { return this.gamepadIndex !== null; }
}
```

---

## Step 2: Keyboard Input Map

Write `projects/{project-id}/game/src/engine/KeyboardManager.ts`:

```typescript
export type GameAction =
  | "move-left" | "move-right" | "jump" | "slide"
  | "pause" | "confirm" | "cancel";

type KeyMap = Record<GameAction, string[]>;

const DEFAULT_KEYMAP: KeyMap = {
  "move-left":  ["ArrowLeft", "KeyA"],
  "move-right": ["ArrowRight", "KeyD"],
  "jump":       ["ArrowUp", "KeyW", "Space"],
  "slide":      ["ArrowDown", "KeyS"],
  "pause":      ["Escape", "KeyP"],
  "confirm":    ["Space", "Enter"],
  "cancel":     ["Escape"],
};

const KEYMAP_STORAGE_KEY = "forge_keymap";

export class KeyboardManager {
  private keymap: KeyMap;
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private justReleasedKeys = new Set<string>();

  constructor() {
    this.keymap = this.loadKeymap();
    window.addEventListener("keydown", (e) => {
      if (!this.heldKeys.has(e.code)) {
        this.justPressedKeys.add(e.code);
      }
      this.heldKeys.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.heldKeys.delete(e.code);
      this.justReleasedKeys.add(e.code);
    });
  }

  /** Call at END of each frame to clear just-pressed/released state */
  flush(): void {
    this.justPressedKeys.clear();
    this.justReleasedKeys.clear();
  }

  isHeld(action: GameAction): boolean {
    return this.keymap[action].some(k => this.heldKeys.has(k));
  }

  isJustPressed(action: GameAction): boolean {
    return this.keymap[action].some(k => this.justPressedKeys.has(k));
  }

  isJustReleased(action: GameAction): boolean {
    return this.keymap[action].some(k => this.justReleasedKeys.has(k));
  }

  /** For key rebinding UI */
  rebind(action: GameAction, primaryKey: string): void {
    this.keymap[action] = [primaryKey, ...this.keymap[action].slice(1)];
    this.saveKeymap();
  }

  getBinding(action: GameAction): string {
    return this.keymap[action][0] ?? "—";
  }

  private loadKeymap(): KeyMap {
    try {
      const stored = localStorage.getItem(KEYMAP_STORAGE_KEY);
      return stored ? { ...DEFAULT_KEYMAP, ...JSON.parse(stored) } : DEFAULT_KEYMAP;
    } catch { return DEFAULT_KEYMAP; }
  }

  private saveKeymap(): void {
    localStorage.setItem(KEYMAP_STORAGE_KEY, JSON.stringify(this.keymap));
  }

  resetToDefaults(): void {
    this.keymap = { ...DEFAULT_KEYMAP };
    localStorage.removeItem(KEYMAP_STORAGE_KEY);
  }
}
```

---

## Step 3: Unified InputRouter

Replace separate touch/keyboard checks with a single router.

Write `projects/{project-id}/game/src/engine/InputRouter.ts`:

```typescript
import { GamepadManager } from "./GamepadManager";
import { KeyboardManager } from "./KeyboardManager";

export interface UnifiedInput {
  moveX: number;        // -1 to 1
  jumpPressed: boolean;
  jumpHeld: boolean;
  slideHeld: boolean;
  pauseJustPressed: boolean;
  confirmJustPressed: boolean;
  cancelJustPressed: boolean;
}

/**
 * Single input source for all game systems.
 * Merges touch, keyboard, and gamepad — whichever is active wins.
 * Touch input is fed in externally via the touchLeft/touchRight/touchJump methods.
 */
export class InputRouter {
  private gamepad: GamepadManager;
  private keyboard: KeyboardManager;

  // Touch state (set by touch event handlers)
  private touchMoveX: number = 0;
  private touchJump: boolean = false;
  private touchJumpPrev: boolean = false;
  private touchSlide: boolean = false;

  constructor() {
    this.gamepad = new GamepadManager((device) => {
      console.log(`Input device switched to: ${device}`);
    });
    this.keyboard = new KeyboardManager();
  }

  // Called by touch controls
  setTouchMove(x: number): void { this.touchMoveX = x; }
  setTouchJump(held: boolean): void {
    this.touchJumpPrev = this.touchJump;
    this.touchJump = held;
  }
  setTouchSlide(held: boolean): void { this.touchSlide = held; }

  /** Read each frame */
  read(): UnifiedInput {
    const gp = this.gamepad.poll();

    const moveX =
      gp.connected ? gp.moveX :
      this.keyboard.isHeld("move-left") ? -1 :
      this.keyboard.isHeld("move-right") ? 1 :
      this.touchMoveX;

    const jumpHeld =
      (gp.connected && gp.jump) ||
      this.keyboard.isHeld("jump") ||
      this.touchJump;

    const jumpPressed =
      (gp.connected && this.gamepad.justPressed("jump", gp)) ||
      this.keyboard.isJustPressed("jump") ||
      (this.touchJump && !this.touchJumpPrev);

    return {
      moveX,
      jumpPressed,
      jumpHeld,
      slideHeld: (gp.connected && gp.slide) || this.keyboard.isHeld("slide") || this.touchSlide,
      pauseJustPressed: this.keyboard.isJustPressed("pause") || (gp.connected && this.gamepad.justPressed("pause", gp)),
      confirmJustPressed: this.keyboard.isJustPressed("confirm") || (gp.connected && this.gamepad.justPressed("confirm", gp)),
      cancelJustPressed: this.keyboard.isJustPressed("cancel") || (gp.connected && this.gamepad.justPressed("cancel", gp)),
    };
  }

  flush(): void { this.keyboard.flush(); }
  get activeDevice() { return this.gamepad.device; }
}
```

---

## Step 4: Input Prompt Icons

Show correct button icons based on active device.

Write `projects/{project-id}/game/src/ui/InputPrompt.ts`:

```typescript
/**
 * Shows the right button icon for the active input device.
 * Tutorial prompts, pause hints, and action labels all use this.
 */
export class InputPrompt {
  static getJumpIcon(device: "touch" | "keyboard" | "gamepad"): string {
    switch (device) {
      case "touch":    return "TAP";
      case "keyboard": return "SPACE";
      case "gamepad":  return "Ⓐ";  // Generic — actual icon depends on controller
    }
  }

  static getMoveIcon(device: "touch" | "keyboard" | "gamepad"): string {
    switch (device) {
      case "touch":    return "D-PAD";
      case "keyboard": return "← →";
      case "gamepad":  return "L-STICK";
    }
  }

  static getPauseIcon(device: "touch" | "keyboard" | "gamepad"): string {
    switch (device) {
      case "touch":    return "II";
      case "keyboard": return "ESC";
      case "gamepad":  return "START";
    }
  }
}
```

---

## Completion Status

Write `controller-agent-complete.json`:

```json
{
  "agent": "controller-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "src/engine/GamepadManager.ts",
    "src/engine/KeyboardManager.ts",
    "src/engine/InputRouter.ts",
    "src/ui/InputPrompt.ts"
  ],
  "supportedControllers": "Any standard gamepad layout (Xbox, PlayStation, generic Bluetooth)",
  "keyRebinding": true,
  "autoDeviceDetection": true,
  "inputPromptIcons": true
}
```
