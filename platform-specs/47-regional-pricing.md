# AGENT SPEC: Regional Pricing
**Agent Name:** regional-pricing-agent
**Reads:** existing monetization setup + store publishing spec
**Writes:** Regional price tier configuration, store-specific pricing tables
**Depends On:** 07-monetization.md, 43-subscription-and-ad-mediation.md complete

---

## What This Builds

A $1.99 IAP in the US is dramatically overpriced for India or Brazil.
Both app stores support regional pricing tiers. This spec configures
appropriate prices per region to maximize revenue from emerging markets.

---

## Step 1: Price Tier Reference Table

Write `projects/{project-id}/store/regional-pricing.json`:

```json
{
  "note": "These are guidelines based on purchasing power parity. Adjust based on your analytics.",
  "products": {
    "remove_ads": {
      "USD": 1.99,
      "tiers": {
        "US": 1.99,  "CA": 2.49,  "GB": 1.79,  "AU": 2.99,
        "DE": 1.99,  "FR": 1.99,  "JP": 250,   "KR": 2500,
        "BR": 7.90,  "MX": 39,    "IN": 99,    "ID": 29000,
        "RU": 129,   "TR": 29,    "SA": 7.99,  "ZA": 34.99
      },
      "appleStoreTier": "Tier 2",
      "googlePlayTier": "1"
    },
    "weekly_pass": {
      "USD": 0.99,
      "tiers": {
        "US": 0.99,  "CA": 1.29,  "GB": 0.99,  "AU": 1.49,
        "DE": 0.99,  "FR": 0.99,  "JP": 120,   "KR": 1200,
        "BR": 3.90,  "MX": 19,    "IN": 49,    "ID": 14000,
        "RU": 69,    "TR": 14,    "SA": 3.99,  "ZA": 17.99
      },
      "appleStoreTier": "Tier 1",
      "googlePlayTier": "0.5"
    },
    "monthly_pass": {
      "USD": 2.99,
      "tiers": {
        "US": 2.99,  "CA": 3.99,  "GB": 2.79,  "AU": 4.49,
        "DE": 2.99,  "FR": 2.99,  "JP": 370,   "KR": 3700,
        "BR": 11.90, "MX": 59,    "IN": 149,   "ID": 44000,
        "RU": 199,   "TR": 44,    "SA": 11.99, "ZA": 54.99
      },
      "appleStoreTier": "Tier 3",
      "googlePlayTier": "1.5"
    }
  },
  "howToApply": {
    "appStore": "App Store Connect → Your App → Pricing → Edit Price → Add Pricing by Country",
    "googlePlay": "Play Console → Your App → Monetize → Products → Edit price → Add local price",
    "note": "Both stores let you override individual country prices. Use the tiers above as starting points."
  }
}
```

---

## Step 2: Price Display in Game

Update `projects/{project-id}/game/src/engine/ShopModal.ts` to show localized prices:

```typescript
/**
 * Display prices from the store's native product list.
 * RevenueCat handles currency formatting per locale automatically.
 * Never hardcode "$1.99" — always read from the product object.
 */
async function getProductPrice(productId: string): Promise<string> {
  const { offerings } = await Purchases.getOfferings();
  const pkg = offerings.current?.availablePackages.find(
    p => p.product.identifier === productId
  );
  // RevenueCat returns the locally-formatted price string
  // e.g. "₹99.00" for India, "R$ 7,90" for Brazil, "US$ 1.99" for US
  return pkg?.product.priceString ?? "$1.99";
}
```

---

## Completion Status

Write `regional-pricing-agent-complete.json`:
```json
{
  "agent": "regional-pricing-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "regionsConfigured": 16,
  "priceFile": "projects/{project-id}/store/regional-pricing.json",
  "manualStep": "Apply prices in App Store Connect and Google Play Console using the reference table",
  "revenueImpact": "Properly tiered pricing typically adds 15-30% revenue from emerging markets"
}
```
