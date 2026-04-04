# MODULE SPEC: Idle / Clicker Engine
**Module Name:** idle-engine
**File:** `modules/idle-engine/`
**Used By:** 03-game-engine.md when `gdd.meta.genre === "idle"` or `"simulation"`
**Registry Key:** `idle-engine`

---

## What an Idle Engine Must Do

- Resources accumulate over time (online and offline)
- Player taps to speed up production
- Buildings/upgrades purchased with accumulated resources
- Prestige system (optional): reset for permanent multipliers
- Offline progress calculated when player returns
- All state persisted to localStorage
- Works for: cookie clicker, idle farm, idle city, clicker RPG

---

## Step 1: Idle Types

Write `src/data/idle.types.ts`:

```typescript
export interface Resource {
  id: string;
  name: string;
  count: number;          // current amount (float for fractional production)
  perSecond: number;      // current production rate (recalculated)
  icon: string;           // asset key or emoji
}

export interface Producer {
  id: string;
  name: string;
  description: string;
  baseCost: number;
  costMultiplier: number; // cost increases by this per purchase (e.g. 1.15)
  baseProduction: number; // resources/second when 1 is owned
  owned: number;
  icon: string;
  unlockedAt: number;     // resource count needed to show this producer
}

export interface Upgrade {
  id: string;
  name: string;
  description: string;
  cost: number;
  purchased: boolean;
  effect: {
    type: "multiply-producer" | "multiply-tap" | "multiply-all";
    targetId?: string;    // for multiply-producer
    multiplier: number;
  };
  unlockedAt: number;     // resource count to show this upgrade
}

export interface IdleLevel {
  id: string;
  resourceName: string;   // e.g. "Acorns", "Coins", "Cookies"
  tapAmount: number;      // resources per tap
  producers: Producer[];
  upgrades: Upgrade[];
  maxPrestige?: number;
}
```

---

## Step 2: Idle Engine Class

Write `src/mechanics/IdleEngine.ts`:

```typescript
import type { Resource, Producer, Upgrade, IdleLevel } from "../data/idle.types";

const SAVE_KEY = "idleSave_v1";

export class IdleEngine {
  private level: IdleLevel;
  private resource: Resource;
  private producers: Producer[];
  private upgrades: Upgrade[];
  private tapMultiplier: number = 1;
  private prestigeCount: number = 0;
  private prestigeMultiplier: number = 1;
  private lastSaveTime: number = Date.now();
  private totalEarned: number = 0;

  constructor(level: IdleLevel) {
    this.level = level;
    this.resource = { id: "main", name: level.resourceName, count: 0, perSecond: 0, icon: "🌰" };
    this.producers = level.producers.map(p => ({ ...p }));
    this.upgrades = level.upgrades.map(u => ({ ...u }));
    this.loadSave();
    this.calculateProduction();
    this.applyOfflineProgress();
  }

  /** Called every frame */
  update(deltaTime: number): void {
    const gain = this.resource.perSecond * deltaTime * this.prestigeMultiplier;
    this.resource.count += gain;
    this.totalEarned += gain;

    // Auto-save every 10 seconds
    if (Date.now() - this.lastSaveTime > 10000) this.save();
  }

  /** Player taps the main clicker */
  tap(): number {
    const gain = this.level.tapAmount * this.tapMultiplier * this.prestigeMultiplier;
    this.resource.count += gain;
    this.totalEarned += gain;
    return gain; // return for tap animation
  }

  /** Buy a producer */
  buyProducer(id: string): boolean {
    const p = this.producers.find(p => p.id === id);
    if (!p) return false;
    const cost = this.getProducerCost(p);
    if (this.resource.count < cost) return false;
    this.resource.count -= cost;
    p.owned++;
    this.calculateProduction();
    this.save();
    return true;
  }

  /** Buy an upgrade */
  buyUpgrade(id: string): boolean {
    const u = this.upgrades.find(u => u.id === id);
    if (!u || u.purchased || this.resource.count < u.cost) return false;
    this.resource.count -= u.cost;
    u.purchased = true;
    this.applyUpgrade(u);
    this.calculateProduction();
    this.save();
    return true;
  }

  private applyUpgrade(u: Upgrade): void {
    if (u.effect.type === "multiply-tap") {
      this.tapMultiplier *= u.effect.multiplier;
    } else if (u.effect.type === "multiply-producer") {
      const p = this.producers.find(p => p.id === u.effect.targetId);
      if (p) p.baseProduction *= u.effect.multiplier;
    } else if (u.effect.type === "multiply-all") {
      for (const p of this.producers) p.baseProduction *= u.effect.multiplier;
    }
  }

  private calculateProduction(): void {
    this.resource.perSecond = this.producers.reduce(
      (total, p) => total + p.baseProduction * p.owned, 0
    );
  }

  getProducerCost(p: Producer): number {
    return Math.floor(p.baseCost * Math.pow(p.costMultiplier, p.owned));
  }

  canAfford(cost: number): boolean {
    return this.resource.count >= cost;
  }

  getVisibleProducers(): Producer[] {
    return this.producers.filter(p => this.totalEarned >= p.unlockedAt || p.owned > 0);
  }

  getVisibleUpgrades(): Upgrade[] {
    return this.upgrades.filter(u => !u.purchased && this.totalEarned >= u.unlockedAt);
  }

  private applyOfflineProgress(): void {
    const saveData = this.getSaveData();
    if (!saveData?.lastSaved) return;
    const offlineSeconds = Math.min((Date.now() - saveData.lastSaved) / 1000, 8 * 3600);
    if (offlineSeconds > 60) {
      const gain = this.resource.perSecond * offlineSeconds * 0.5; // 50% offline efficiency
      this.resource.count += gain;
      this.totalEarned += gain;
    }
  }

  private save(): void {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      resourceCount: this.resource.count,
      totalEarned: this.totalEarned,
      producers: this.producers.map(p => ({ id: p.id, owned: p.owned, baseProduction: p.baseProduction })),
      upgrades: this.upgrades.map(u => ({ id: u.id, purchased: u.purchased })),
      tapMultiplier: this.tapMultiplier,
      prestigeCount: this.prestigeCount,
      prestigeMultiplier: this.prestigeMultiplier,
      lastSaved: Date.now(),
    }));
    this.lastSaveTime = Date.now();
  }

  private loadSave(): void {
    const data = this.getSaveData();
    if (!data) return;
    this.resource.count = data.resourceCount ?? 0;
    this.totalEarned = data.totalEarned ?? 0;
    this.tapMultiplier = data.tapMultiplier ?? 1;
    this.prestigeCount = data.prestigeCount ?? 0;
    this.prestigeMultiplier = data.prestigeMultiplier ?? 1;
    for (const saved of data.producers ?? []) {
      const p = this.producers.find(p => p.id === saved.id);
      if (p) { p.owned = saved.owned; p.baseProduction = saved.baseProduction; }
    }
    for (const saved of data.upgrades ?? []) {
      const u = this.upgrades.find(u => u.id === saved.id);
      if (u) { u.purchased = saved.purchased; if (u.purchased) this.applyUpgrade(u); }
    }
  }

  private getSaveData(): any {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null"); }
    catch { return null; }
  }

  formatNumber(n: number): string {
    if (n >= 1e12) return (n / 1e12).toFixed(1) + "T";
    if (n >= 1e9)  return (n / 1e9).toFixed(1) + "B";
    if (n >= 1e6)  return (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3)  return (n / 1e3).toFixed(1) + "K";
    return Math.floor(n).toString();
  }

  get resourceCount(): number { return this.resource.count; }
  get resourcePerSecond(): number { return this.resource.perSecond * this.prestigeMultiplier; }
  get resourceName(): string { return this.resource.name; }
}
```

---

## Step 3: Register Module

Update `modules/registry.json` and copy:
```bash
mkdir -p modules/idle-engine
cp projects/{project-id}/game/src/mechanics/IdleEngine.ts modules/idle-engine/
cp projects/{project-id}/game/src/data/idle.types.ts modules/idle-engine/
```

Write `modules/idle-engine/module-complete.json`:
```json
{
  "module": "idle-engine",
  "status": "ready",
  "timestamp": "{ISO timestamp}",
  "knownLimitations": [
    "No prestige system UI yet (engine supports it, UI not built)",
    "No cloud save — localStorage only"
  ]
}
```
