# AGENT SPEC: Subscription Monetization Model
**Agent Name:** subscription-monetization-agent
**Reads:** existing game source + 07-monetization.md
**Writes:** Weekly/monthly subscription IAP, subscription state manager, subscriber benefits
**Depends On:** 07-monetization.md complete

---

## What This Builds

Subscription-based monetization as an alternative to one-time IAP.
A player pays weekly or monthly for an "All Access Pass" — gets
ad-free experience, bonus currency, and exclusive content.
Works alongside existing one-time IAP (not a replacement).

---

## Step 1: Subscription Products

Define in `gdd.json` under `monetization.subscriptions`:

```json
{
  "monetization": {
    "subscriptions": [
      {
        "id": "weekly_pass",
        "name": "Weekly Pass",
        "description": "Ad-free + 200 coins/week",
        "period": "weekly",
        "price": 0.99,
        "benefits": ["no_ads", "weekly_coins_200", "exclusive_skin"]
      },
      {
        "id": "monthly_pass",
        "name": "Monthly Pass",
        "description": "Ad-free + 1000 coins/month + all skins",
        "period": "monthly",
        "price": 2.99,
        "benefits": ["no_ads", "monthly_coins_1000", "all_skins"]
      }
    ]
  }
}
```

---

## Step 2: Subscription State Manager

Write `projects/{project-id}/game/src/engine/SubscriptionManager.ts`:

```typescript
import Purchases, {
  CustomerInfo,
  PurchasesOffering,
} from "@revenuecat/purchases-capacitor";

const SUBSCRIPTION_KEY = "forge_subscription_v1";

export type SubscriptionTier = "none" | "weekly" | "monthly";

export interface SubscriptionState {
  tier: SubscriptionTier;
  expiresAt: string | null;
  benefits: string[];
  lastVerifiedAt: string;
}

/**
 * Manages subscription state via RevenueCat.
 * Checks subscription status on launch and after purchases.
 * Caches state locally so the game works offline.
 *
 * Benefits are enforced locally — the server also verifies
 * for any server-side benefits (ad suppression, exclusive content).
 */
export class SubscriptionManager {
  private state: SubscriptionState = {
    tier: "none",
    expiresAt: null,
    benefits: [],
    lastVerifiedAt: new Date(0).toISOString(),
  };

  constructor() {
    this.loadCached();
  }

  async init(apiKey: string): Promise<void> {
    await Purchases.configure({ apiKey });
    await this.refresh();
  }

  /** Refresh subscription status from RevenueCat */
  async refresh(): Promise<void> {
    try {
      const { customerInfo } = await Purchases.getCustomerInfo();
      this.updateFromCustomerInfo(customerInfo);
    } catch {
      // Use cached state — network unavailable
    }
  }

  /** Open the subscription purchase UI */
  async purchase(productId: string): Promise<boolean> {
    try {
      const { offerings } = await Purchases.getOfferings();
      const offering = offerings.current;
      if (!offering) return false;

      const pkg = offering.availablePackages.find(
        p => p.product.identifier === productId
      );
      if (!pkg) return false;

      const { customerInfo } = await Purchases.purchasePackage({ aPackage: pkg });
      this.updateFromCustomerInfo(customerInfo);
      return true;
    } catch (e: any) {
      if (e.code === "1") return false; // User cancelled
      throw e;
    }
  }

  /** Restore previous purchases (required by App Store) */
  async restore(): Promise<void> {
    const { customerInfo } = await Purchases.restorePurchases();
    this.updateFromCustomerInfo(customerInfo);
  }

  private updateFromCustomerInfo(info: CustomerInfo): void {
    const hasWeekly  = info.entitlements.active["weekly_pass"] !== undefined;
    const hasMonthly = info.entitlements.active["monthly_pass"] !== undefined;

    const tier: SubscriptionTier = hasMonthly ? "monthly" : hasWeekly ? "weekly" : "none";
    const benefits = this.getBenefitsForTier(tier);

    this.state = {
      tier,
      expiresAt: hasMonthly
        ? info.entitlements.active["monthly_pass"]?.expirationDate ?? null
        : hasWeekly
          ? info.entitlements.active["weekly_pass"]?.expirationDate ?? null
          : null,
      benefits,
      lastVerifiedAt: new Date().toISOString(),
    };
    this.saveCache();
  }

  private getBenefitsForTier(tier: SubscriptionTier): string[] {
    switch (tier) {
      case "monthly": return ["no_ads", "monthly_coins_1000", "all_skins"];
      case "weekly":  return ["no_ads", "weekly_coins_200", "exclusive_skin"];
      default:        return [];
    }
  }

  /** Check if a specific benefit is active */
  hasBenefit(benefit: string): boolean {
    return this.state.benefits.includes(benefit);
  }

  get isSubscribed(): boolean { return this.state.tier !== "none"; }
  get tier(): SubscriptionTier { return this.state.tier; }

  /** Whether to show ads — false if subscriber */
  get shouldShowAds(): boolean { return !this.hasBenefit("no_ads"); }

  private loadCached(): void {
    try {
      const raw = localStorage.getItem(SUBSCRIPTION_KEY);
      if (raw) this.state = JSON.parse(raw);
    } catch {}
  }

  private saveCache(): void {
    localStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(this.state));
  }
}

// Wire into ad system:
// if (subscriptionManager.shouldShowAds) { showInterstitialAd(); }
```

---

## Completion Status

Write `subscription-monetization-agent-complete.json`:
```json
{
  "agent": "subscription-monetization-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "products": ["weekly_pass ($0.99)", "monthly_pass ($2.99)"],
  "benefits": ["no_ads", "weekly/monthly coins", "exclusive skins"],
  "adSuppression": "Subscriber benefit — checked before every ad display",
  "offlineSupport": "Cached subscription state works without network",
  "restore": "Restore Purchases button required by Apple"
}
```

---

# AGENT SPEC: Ad Mediation (Multi-Network)
**Agent Name:** ad-mediation-agent
**Reads:** existing game source + 07-monetization.md
**Writes:** Updated AppLovin MAX config with multiple networks, waterfall setup
**Depends On:** 07-monetization.md complete
**Note:** This builds on top of spec 07 — do not replace it, extend it

---

## What This Builds

AppLovin MAX is actually a mediation platform. Currently spec 07 uses it
as a single-network solution. This spec configures the full mediation
waterfall so multiple ad networks compete for each impression, driving
eCPM up by 40-80% compared to a single network.

---

## Step 1: Networks to Add

Update `android/app/build.gradle` dependencies:

```gradle
dependencies {
  // Already added by spec 07:
  implementation 'com.applovin:applovin-sdk:+'

  // ADD — mediation adapters (AppLovin MAX downloads the actual SDKs):
  implementation 'com.applovin.mediation:google-adapter:+'        // Google AdMob
  implementation 'com.applovin.mediation:meta-adapter:+'          // Meta Audience Network
  implementation 'com.applovin.mediation:unity-adapter:+'         // Unity Ads
  implementation 'com.applovin.mediation:ironsource-adapter:+'    // IronSource
  implementation 'com.applovin.mediation:mintegral-adapter:+'     // Mintegral (strong for Asia)
}
```

---

## Step 2: Network Setup Checklist

Each network requires a separate developer account and app registration.
The agent writes a setup guide:

Write `projects/{project-id}/store/ad-network-setup.md`:

```markdown
# Ad Network Setup Checklist

All networks are managed through AppLovin MAX dashboard.
Register the app on each network, then add credentials to MAX.

## Required Accounts

### Google AdMob
1. admob.google.com → Add app
2. Create Rewarded + Interstitial ad units
3. Copy App ID → add to AndroidManifest as meta-data
4. Copy ad unit IDs → add to MAX dashboard

### Meta Audience Network
1. developers.facebook.com/apps → Add app
2. Monetization Manager → Create placement IDs
3. Add App ID and Placement IDs to MAX dashboard
4. Note: Requires Facebook Login SDK (adds ~2MB to app size)

### Unity Ads
1. operate.dashboard.unity3d.com → Add project
2. Create ad units for rewarded + interstitial
3. Copy Game ID and placement IDs to MAX dashboard

### IronSource
1. platform.ironsrc.com → Add app
2. Copy App Key → add to MAX dashboard
3. Create placements in IronSource dashboard

## MAX Waterfall Priority
Set in AppLovin MAX dashboard under Networks tab.
Suggested starting order (adjust based on your eCPM data after 2 weeks):
1. AppLovin Exchange (bidding — always on top)
2. Google AdMob (bidding)
3. Meta (bidding)
4. Unity Ads (waterfall — CPM floors)
5. IronSource (waterfall — CPM floors)
6. Mintegral (waterfall — Asia traffic)

## Expected eCPM Improvement
Single network (AppLovin only): $8-15 eCPM
Full mediation waterfall: $15-30 eCPM
Improvement: 40-100% more revenue per ad impression
```

---

## Step 3: Regional Network Optimization

```typescript
// In monetization.ts — select ad unit IDs based on locale
export function getAdUnitId(
  type: "rewarded" | "interstitial",
  locale: string
): string {
  // Asian markets tend to perform better with Mintegral
  // Use the same MAX ad unit — network selection is automatic via mediation
  // No code changes needed — MAX handles network selection per impression
  return type === "rewarded"
    ? import.meta.env.VITE_REWARDED_AD_UNIT
    : import.meta.env.VITE_INTERSTITIAL_AD_UNIT;
}
```

---

## Completion Status

Write `ad-mediation-agent-complete.json`:
```json
{
  "agent": "ad-mediation-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "networksAdded": ["Google AdMob", "Meta Audience Network", "Unity Ads", "IronSource", "Mintegral"],
  "mediationPlatform": "AppLovin MAX (already integrated in spec 07)",
  "setupGuideWritten": true,
  "codeChanges": "Minimal — mediation is configured in MAX dashboard, not code",
  "expectedECPMImprovement": "40-100% vs single network",
  "manualStep": "Register app on each network and add credentials to AppLovin MAX dashboard"
}
```
