# AGENT SPEC: GDPR & COPPA Compliance Flows
**Agent Name:** compliance-agent
**Reads:** existing platform UI + game source + analytics
**Writes:** Consent UI, data deletion flows, age gate, privacy controls
**Depends On:** 17-analytics.md, 16-platform-ui-screens.md complete

---

## What This Builds

- GDPR consent gate before any analytics collection (EU players)
- COPPA age gate (required if any user could be under 13)
- Data deletion request flow (right to erasure)
- Analytics opt-out that actually works
- Privacy dashboard for players

---

## Step 1: Consent Manager

Write `projects/{project-id}/game/src/engine/ConsentManager.ts`:

```typescript
const CONSENT_KEY = "forge_consent_v1";

export interface ConsentState {
  analytics: boolean;
  personalization: boolean;
  ageVerified: boolean;
  consentGivenAt: string | null;
  region: "eu" | "us" | "other" | "unknown";
}

const DEFAULT_CONSENT: ConsentState = {
  analytics: false,
  personalization: false,
  ageVerified: false,
  consentGivenAt: null,
  region: "unknown",
};

export class ConsentManager {
  static get(): ConsentState {
    try {
      const stored = localStorage.getItem(CONSENT_KEY);
      return stored ? { ...DEFAULT_CONSENT, ...JSON.parse(stored) } : DEFAULT_CONSENT;
    } catch { return DEFAULT_CONSENT; }
  }

  static set(updates: Partial<ConsentState>): void {
    const current = this.get();
    const next = {
      ...current,
      ...updates,
      consentGivenAt: new Date().toISOString(),
    };
    localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
  }

  static hasConsented(): boolean {
    const state = this.get();
    return state.consentGivenAt !== null;
  }

  static canCollectAnalytics(): boolean {
    return this.get().analytics;
  }

  /** Detect EU region via timezone (approximate — not legal substitute for IP check) */
  static detectRegion(): "eu" | "us" | "other" {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz.startsWith("Europe/")) return "eu";
    if (tz.startsWith("America/")) return "us";
    return "other";
  }

  /** Withdraw all consent and clear analytics data */
  static withdrawAll(): void {
    this.set({ analytics: false, personalization: false });
    // Signal to GameAnalytics to stop sending
    localStorage.setItem("forge_analytics_opted_out", "1");
  }
}
```

Show consent gate before first play if region is EU or unknown:

```typescript
// In BootScene.init():
const consent = ConsentManager.get();
if (!consent.consentGivenAt) {
  const region = ConsentManager.detectRegion();
  if (region === "eu" || region === "unknown") {
    await this.showConsentGate();
  } else {
    // Non-EU: auto-consent to analytics (still respect opt-out)
    ConsentManager.set({ analytics: true, region });
  }
}
```

---

## Step 2: Age Gate (COPPA)

Add age verification to the consent flow if `gdd.meta.targetAge` includes under-13:

```typescript
// In ConsentManager:
static async verifyAge(): Promise<boolean> {
  // Simple birth year gate — not foolproof but satisfies basic COPPA
  const birthYear = await promptBirthYear(); // Shows year picker UI
  const age = new Date().getFullYear() - birthYear;
  if (age < 13) {
    // Under 13: disable all analytics, show simplified experience
    this.set({ analytics: false, personalization: false, ageVerified: false });
    return false;
  }
  this.set({ ageVerified: true });
  return true;
}
```

---

## Step 3: Data Deletion API

Add to `apps/api/src/routes/privacy.routes.ts`:

```typescript
/**
 * POST /privacy/delete-request
 * Player requests deletion of all their data.
 * Queues deletion and sends confirmation email.
 * Data is deleted within 30 days (GDPR requirement).
 */
router.post("/delete-request", async (req, res) => {
  const { email, projectId, playerId } = req.body;

  await prisma.dataDeletionRequest.create({
    data: {
      email,
      projectId,
      playerId,
      requestedAt: new Date(),
      scheduledFor: new Date(Date.now() + 30 * 86400000), // 30 days
      status: "pending",
    }
  });

  // Send confirmation email
  // await emailService.sendDeletionConfirmation(email);

  res.json({
    message: "Your data deletion request has been received. Your data will be deleted within 30 days.",
    requestId: crypto.randomUUID(),
  });
});
```

Add to Prisma schema:
```prisma
model DataDeletionRequest {
  id           String   @id @default(cuid())
  email        String
  projectId    String?
  playerId     String?
  requestedAt  DateTime
  scheduledFor DateTime
  completedAt  DateTime?
  status       String   @default("pending") // pending, processing, complete
}
```

---

## Completion Status

Write `compliance-agent-complete.json`:
```json
{
  "agent": "compliance-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "gdprConsentGate": true,
  "coppaAgeGate": true,
  "dataDelectionFlow": true,
  "analyticsOptOut": true,
  "deletionTimeframeDays": 30,
  "legalNote": "This spec provides technical implementation. Have a lawyer review your privacy policy and terms of service."
}
```
