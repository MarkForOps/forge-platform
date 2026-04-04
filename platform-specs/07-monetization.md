# AGENT SPEC: Monetization Agent
**Agent Name:** monetization-agent
**Reads:** `gdd.json` + `/projects/{project-id}/game/src/`
**Writes:** Modifies game source — adds SDK integrations
**Depends On:** 03-game-engine.md complete
**Parallel With:** 04-qa-testing.md
**Next Agent:** Feeds back into 04-qa-testing.md for final check

---

## Your Job

Wire the monetization layer into the game. This means integrating the rewarded ads SDK, implementing in-app purchase flows, and adding all the game hooks that trigger monetization events. You modify existing game source files — you do not create new scenes, you extend existing ones.

---

## Step 1: Read the Monetization Config

From `gdd.monetization`:
- `primaryModel` → determines which SDKs to initialize
- `iapItems` → defines the purchase catalog
- `adPlacements` → defines where and when ads appear

---

## Step 2: Install Ad SDK

Add to `package.json` dependencies:

```json
{
  "@capacitor-community/applovin-max": "^1.0.0",
  "@capacitor/purchases": "^7.0.0"
}
```

Create `src/monetization/AdManager.ts`:

```typescript
import { AppLovinMAX } from "@capacitor-community/applovin-max";

/**
 * Manages all ad initialization, loading, and display.
 * Call AdManager.init() once at app startup.
 */
export class AdManager {
  private static readonly SDK_KEY = process.env.APPLOVIN_SDK_KEY!;
  private static readonly REWARDED_AD_UNIT_IOS = process.env.REWARDED_AD_UNIT_IOS!;
  private static readonly REWARDED_AD_UNIT_ANDROID = process.env.REWARDED_AD_UNIT_ANDROID!;
  private static readonly INTERSTITIAL_AD_UNIT_IOS = process.env.INTERSTITIAL_AD_UNIT_IOS!;
  private static readonly INTERSTITIAL_AD_UNIT_ANDROID = process.env.INTERSTITIAL_AD_UNIT_ANDROID!;

  private static isInitialized = false;
  private static rewardedAdLoaded = false;
  private static interstitialLoaded = false;
  private static interstitialShowCount = 0;

  /** Initialize SDK. Call once from main.ts */
  static async init(): Promise<void> {
    if (this.isInitialized) return;

    await AppLovinMAX.initialize({ sdkKey: this.SDK_KEY });

    // Set up event listeners
    AppLovinMAX.addListener("OnRewardedAdLoadedEvent", () => {
      this.rewardedAdLoaded = true;
    });

    AppLovinMAX.addListener("OnRewardedAdFailedToLoadEvent", () => {
      this.rewardedAdLoaded = false;
      // Retry after 5 seconds
      setTimeout(() => this.loadRewardedAd(), 5000);
    });

    AppLovinMAX.addListener("OnInterstitialLoadedEvent", () => {
      this.interstitialLoaded = true;
    });

    // Start loading ads
    await this.loadRewardedAd();
    await this.loadInterstitialAd();

    this.isInitialized = true;
  }

  private static async loadRewardedAd(): Promise<void> {
    const adUnit = this.getPlatformAdUnit(
      this.REWARDED_AD_UNIT_IOS,
      this.REWARDED_AD_UNIT_ANDROID
    );
    await AppLovinMAX.loadRewardedAd({ adUnitId: adUnit });
  }

  private static async loadInterstitialAd(): Promise<void> {
    const adUnit = this.getPlatformAdUnit(
      this.INTERSTITIAL_AD_UNIT_IOS,
      this.INTERSTITIAL_AD_UNIT_ANDROID
    );
    await AppLovinMAX.loadInterstitial({ adUnitId: adUnit });
  }

  /**
   * Show a rewarded ad. Returns true if reward was earned.
   * Always preloads the next ad after showing.
   */
  static async showRewardedAd(): Promise<boolean> {
    if (!this.rewardedAdLoaded) return false;

    return new Promise((resolve) => {
      const adUnit = this.getPlatformAdUnit(
        this.REWARDED_AD_UNIT_IOS,
        this.REWARDED_AD_UNIT_ANDROID
      );

      AppLovinMAX.addListener("OnRewardedAdReceivedRewardEvent", () => {
        this.rewardedAdLoaded = false;
        this.loadRewardedAd(); // Preload next
        resolve(true);
      });

      AppLovinMAX.addListener("OnRewardedAdHiddenEvent", () => {
        resolve(false); // Ad closed without reward
      });

      AppLovinMAX.showRewardedAd({ adUnitId: adUnit });
    });
  }

  /**
   * Show interstitial ad — respects frequency cap from GDD.
   * Only shows every N levels as configured.
   */
  static async maybeShowInterstitial(triggerCount: number, frequency: number): Promise<void> {
    if (triggerCount % frequency !== 0) return;
    if (!this.interstitialLoaded) return;

    const adUnit = this.getPlatformAdUnit(
      this.INTERSTITIAL_AD_UNIT_IOS,
      this.INTERSTITIAL_AD_UNIT_ANDROID
    );

    AppLovinMAX.addListener("OnInterstitialHiddenEvent", () => {
      this.interstitialLoaded = false;
      this.loadInterstitialAd(); // Preload next
    });

    await AppLovinMAX.showInterstitial({ adUnitId: adUnit });
  }

  /** Returns true if a rewarded ad is ready to show */
  static isRewardedAdReady(): boolean {
    return this.rewardedAdLoaded;
  }

  private static getPlatformAdUnit(iosUnit: string, androidUnit: string): string {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ? iosUnit : androidUnit;
  }
}
```

---

## Step 3: Implement In-App Purchases

Create `src/monetization/IAPManager.ts`:

```typescript
import { Purchases, LOG_LEVEL } from "@capacitor/purchases";

/**
 * Manages in-app purchases using RevenueCat for cross-platform IAP.
 * RevenueCat handles receipt validation, restoring purchases, and
 * cross-platform entitlement management.
 */
export class IAPManager {
  private static readonly REVENUECAT_API_KEY_IOS = process.env.REVENUECAT_IOS_KEY!;
  private static readonly REVENUECAT_API_KEY_ANDROID = process.env.REVENUECAT_ANDROID_KEY!;

  static async init(): Promise<void> {
    const apiKey = /iPad|iPhone|iPod/.test(navigator.userAgent)
      ? this.REVENUECAT_API_KEY_IOS
      : this.REVENUECAT_API_KEY_ANDROID;

    await Purchases.configure({ apiKey });
  }

  /**
   * Fetch available products from the store.
   * Product IDs must match what's configured in App Store Connect / Google Play Console.
   */
  static async getProducts(productIds: string[]): Promise<Product[]> {
    const offerings = await Purchases.getOfferings();
    return offerings.current?.availablePackages.map(pkg => ({
      id: pkg.product.identifier,
      title: pkg.product.title,
      description: pkg.product.description,
      price: pkg.product.priceString,
      type: pkg.packageType,
    })) ?? [];
  }

  /**
   * Purchase a product. Returns true if purchase succeeded.
   */
  static async purchase(productId: string): Promise<boolean> {
    try {
      const offerings = await Purchases.getOfferings();
      const pkg = offerings.current?.availablePackages.find(
        p => p.product.identifier === productId
      );
      if (!pkg) return false;

      const result = await Purchases.purchasePackage({ aPackage: pkg });
      return result.customerInfo.entitlements.active[productId] !== undefined;
    } catch (error: any) {
      if (error.code === "1") return false; // User cancelled
      console.error("Purchase failed:", error);
      return false;
    }
  }

  /**
   * Restore purchases — REQUIRED by both App Store and Google Play.
   * Must be accessible from Settings screen.
   */
  static async restorePurchases(): Promise<string[]> {
    const result = await Purchases.restorePurchases();
    return Object.keys(result.customerInfo.entitlements.active);
  }

  /**
   * Check if user owns an entitlement.
   */
  static async hasEntitlement(entitlementId: string): Promise<boolean> {
    const info = await Purchases.getCustomerInfo();
    return entitlementId in info.customerInfo.entitlements.active;
  }
}
```

---

## Step 4: Wire IAP Items from GDD

Read `gdd.monetization.iapItems` and create the product configuration:

Create `src/data/iap-config.ts`:

```typescript
// Auto-generated from gdd.monetization.iapItems
// Do not edit manually — re-run monetization agent to update

export interface IAPConfig {
  productId: string;
  type: "consumable" | "non-consumable" | "subscription";
  displayName: string;
  description: string;
  price: number;
  value: string;
}

// Generated from GDD - replace with actual product IDs from App Store Connect
export const IAP_ITEMS: IAPConfig[] = [
  // These are populated from gdd.monetization.iapItems
  // Example for a match-3 game with no-ads + level pack:
  {
    productId: "com.yourgame.remove_ads",
    type: "non-consumable",
    displayName: "Remove Ads",
    description: "Enjoy the game without any advertisements",
    price: 1.99,
    value: "ad_free"
  },
  {
    productId: "com.yourgame.level_pack_1",
    type: "non-consumable",
    displayName: "Bonus Level Pack",
    description: "20 additional hand-crafted levels",
    price: 0.99,
    value: "20_levels"
  },
  {
    productId: "com.yourgame.coin_pack_small",
    type: "consumable",
    displayName: "Small Coin Pack",
    description: "500 coins to spend on power-ups",
    price: 0.99,
    value: "500_coins"
  },
  {
    productId: "com.yourgame.coin_pack_large",
    type: "consumable",
    displayName: "Large Coin Pack",
    description: "2500 coins — best value!",
    price: 3.99,
    value: "2500_coins"
  }
  // Additional items generated from gdd.monetization.iapItems
];
```

---

## Step 5: Add Ad Triggers to Game Scenes

Modify existing scene files to call AdManager at the right moments.

**Modify `src/scenes/ResultScene.ts`** — add rewarded ad offer:

```typescript
// ADD to ResultScene.ts — after showing lose screen
if (isLoseScreen && AdManager.isRewardedAdReady()) {
  // Show "Watch ad to continue" button
  this.renderContinueWithAdButton(ctx);
}

// Handler when continue button tapped:
async handleContinueWithAd(): Promise<void> {
  const rewarded = await AdManager.showRewardedAd();
  if (rewarded) {
    // Resume the level with half moves/time restored
    this.engine.grantContinue();
    SceneManager.load(new GameScene(this.currentLevel));
  }
}
```

**Modify `src/scenes/LevelSelectScene.ts`** — interstitial between levels:

```typescript
// ADD to level selection handler
async handleLevelSelect(levelId: number): Promise<void> {
  // Show interstitial every 3 level selections
  await AdManager.maybeShowInterstitial(this.levelSelectCount++, 3);
  SceneManager.load(new GameScene(levelId));
}
```

**Modify `src/scenes/GameScene.ts`** — add store button to HUD:

```typescript
// ADD shop button to HUD
renderShopButton(ctx: CanvasRenderingContext2D): void {
  // Coin icon + "GET MORE" text in top-right area
  // Tapping opens the shop modal
}
```

---

## Step 6: Create the Shop Modal

Create `src/ui/ShopModal.ts`:

```typescript
/**
 * In-game shop showing all IAP items.
 * Opened from HUD shop button or from lose screen.
 */
export class ShopModal {
  private items: IAPConfig[];
  private onClose: () => void;

  constructor(onClose: () => void) {
    this.items = IAP_ITEMS;
    this.onClose = onClose;
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Semi-transparent overlay
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    // Modal panel
    // Title: "Shop"
    // List each IAP item with name, description, price button
    // Restore purchases button (REQUIRED)
    // Close button
  }

  async handlePurchase(productId: string): Promise<void> {
    const success = await IAPManager.purchase(productId);
    if (success) {
      // Apply the purchase effect immediately
      this.applyPurchase(productId);
      // Show success feedback
    } else {
      // Show "purchase failed" feedback — don't punish user
    }
  }

  private applyPurchase(productId: string): void {
    const item = IAP_ITEMS.find(i => i.productId === productId);
    if (!item) return;

    switch (item.value) {
      case "ad_free":
        SaveManager.set("adsRemoved", true);
        break;
      case "20_levels":
        SaveManager.set("bonusLevelPackUnlocked", true);
        break;
      case "500_coins":
        SaveManager.increment("coins", 500);
        break;
      case "2500_coins":
        SaveManager.increment("coins", 2500);
        break;
    }
  }
}
```

---

## Step 7: Update AdManager to Respect "Remove Ads"

Modify `AdManager.ts`:

```typescript
// At the start of maybeShowInterstitial and showRewardedAd offer:
if (await IAPManager.hasEntitlement("ad_free") || SaveManager.get("adsRemoved")) {
  return; // Never show ads to paying users
}
```

---

## Step 8: Add Revenue Environment Variables

Add to `.env`:

```
APPLOVIN_SDK_KEY=
REWARDED_AD_UNIT_IOS=
REWARDED_AD_UNIT_ANDROID=
INTERSTITIAL_AD_UNIT_IOS=
INTERSTITIAL_AD_UNIT_ANDROID=
REVENUECAT_IOS_KEY=
REVENUECAT_ANDROID_KEY=
```

---

## Step 9: Write Completion Status

Write `/projects/{project-id}/monetization-agent-complete.json`:

```json
{
  "agent": "monetization-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "implemented": {
    "rewardedAds": true,
    "interstitialAds": true,
    "iapCount": 4,
    "shopModal": true,
    "restorePurchases": true,
    "adFreeSupport": true
  },
  "filesTouched": [
    "src/monetization/AdManager.ts",
    "src/monetization/IAPManager.ts",
    "src/data/iap-config.ts",
    "src/ui/ShopModal.ts",
    "src/scenes/ResultScene.ts",
    "src/scenes/LevelSelectScene.ts",
    "src/scenes/GameScene.ts"
  ],
  "nextAgent": "QA agent should re-check monetization flows"
}
```
