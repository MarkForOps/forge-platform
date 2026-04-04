# AGENT SPEC: Creator Revenue & Payouts
**Agent Name:** payouts-agent
**Writes:** Stripe Connect integration + payout logic + earnings dashboard
**Depends On:** 09-backend-api.md, 10-database.md, 07-monetization.md complete

---

## Revenue Flow

```
Player pays → App Store/Google Play
    → Platform receives (after 15-30% store cut)
    → Platform takes 15% (Creator tier) or 0% (Pro tier)
    → Creator receives remainder via Stripe Connect
```

---

## Step 1: Database — Revenue Tracking

Add to Prisma schema:

```prisma
model RevenueEvent {
  id              String   @id @default(cuid())
  projectId       String
  userId          String
  source          String   // "iap" | "ads"
  grossAmount     Float    // what the store reports
  storecut        Float    // Apple/Google cut (30%)
  platformShare   Float    // our cut (15% Creator, 0% Pro)
  creatorAmount   Float    // what creator gets
  currency        String   @default("USD")
  reportedAt      DateTime
  paidOut         Boolean  @default(false)
  stripePayoutId  String?
  createdAt       DateTime @default(now())

  @@index([userId, paidOut])
  @@index([projectId])
}

model StripeConnectAccount {
  id                String   @id @default(cuid())
  userId            String   @unique
  stripeAccountId   String   @unique  // acct_xxx
  onboardingComplete Boolean @default(false)
  payoutsEnabled    Boolean  @default(false)
  createdAt         DateTime @default(now())
}
```

Run: `npx prisma migrate dev --name add-payouts`

---

## Step 2: Stripe Connect Onboarding

Add to `apps/api/src/routes/billing.routes.ts`:

```typescript
/** POST /billing/connect/onboard — start Stripe Connect for a creator */
router.post("/connect/onboard", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) return res.status(404).json({ error: "User not found" });

    // Get or create Connect account
    let connectAccount = await prisma.stripeConnectAccount.findUnique({
      where: { userId: req.userId! }
    });

    if (!connectAccount) {
      const account = await stripe.accounts.create({
        type: "express",
        email: user.email,
        capabilities: { transfers: { requested: true } },
        metadata: { userId: req.userId! },
      });
      connectAccount = await prisma.stripeConnectAccount.create({
        data: {
          userId: req.userId!,
          stripeAccountId: account.id,
        }
      });
    }

    // Create onboarding link
    const accountLink = await stripe.accountLinks.create({
      account: connectAccount.stripeAccountId,
      refresh_url: `${process.env.FRONTEND_URL}/settings?connect=refresh`,
      return_url: `${process.env.FRONTEND_URL}/settings?connect=success`,
      type: "account_onboarding",
    });

    res.json({ url: accountLink.url });
  } catch (err) { next(err); }
});

/** GET /billing/connect/status — check if payouts are ready */
router.get("/connect/status", requireAuth, async (req, res, next) => {
  try {
    const connectAccount = await prisma.stripeConnectAccount.findUnique({
      where: { userId: req.userId! }
    });

    if (!connectAccount) return res.json({ connected: false });

    const account = await stripe.accounts.retrieve(connectAccount.stripeAccountId);
    const payoutsEnabled = account.payouts_enabled ?? false;

    // Update DB
    await prisma.stripeConnectAccount.update({
      where: { userId: req.userId! },
      data: { payoutsEnabled, onboardingComplete: account.details_submitted }
    });

    res.json({ connected: true, payoutsEnabled, onboardingComplete: account.details_submitted });
  } catch (err) { next(err); }
});
```

---

## Step 3: Revenue Share Calculation Service

Write `apps/api/src/services/revenue.service.ts`:

```typescript
import { prisma } from "../../../packages/database/src";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const STORE_CUT = 0.30;        // Apple/Google take 30%
const PLATFORM_SHARE_CREATOR = 0.15;  // our cut on Creator plan
const PLATFORM_SHARE_PRO = 0.00;      // no cut on Pro plan

export class RevenueService {

  /**
   * Record revenue from app store webhook.
   * Called when App Store / Google Play reports a purchase.
   */
  static async recordRevenue(
    projectId: string,
    grossAmount: number,
    source: "iap" | "ads"
  ): Promise<void> {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { user: true }
    });
    if (!project) return;

    const storeCut = grossAmount * STORE_CUT;
    const netAmount = grossAmount - storeCut;
    const platformShare = project.user.plan === "CREATOR"
      ? netAmount * PLATFORM_SHARE_CREATOR
      : 0;
    const creatorAmount = netAmount - platformShare;

    await prisma.revenueEvent.create({
      data: {
        projectId,
        userId: project.userId,
        source,
        grossAmount,
        storecut: storeCut,
        platformShare,
        creatorAmount,
        reportedAt: new Date(),
      }
    });

    // Update project total
    await prisma.project.update({
      where: { id: projectId },
      data: {
        totalRevenue: { increment: grossAmount },
        platformShare: { increment: platformShare },
      }
    });
  }

  /**
   * Process pending payouts for a creator.
   * Run this via cron job weekly.
   */
  static async processPayout(userId: string): Promise<void> {
    const connectAccount = await prisma.stripeConnectAccount.findUnique({
      where: { userId }
    });
    if (!connectAccount?.payoutsEnabled) return;

    const unpaid = await prisma.revenueEvent.findMany({
      where: { userId, paidOut: false }
    });
    if (!unpaid.length) return;

    const totalAmount = unpaid.reduce((sum, r) => sum + r.creatorAmount, 0);
    if (totalAmount < 10) return; // minimum $10 payout threshold

    const amountCents = Math.floor(totalAmount * 100);

    // Transfer to creator's Stripe account
    const transfer = await stripe.transfers.create({
      amount: amountCents,
      currency: "usd",
      destination: connectAccount.stripeAccountId,
      metadata: { userId, eventCount: unpaid.length.toString() },
    });

    // Mark as paid
    await prisma.revenueEvent.updateMany({
      where: { id: { in: unpaid.map(r => r.id) } },
      data: { paidOut: true, stripePayoutId: transfer.id },
    });
  }

  /** Get earnings summary for dashboard */
  static async getEarnings(userId: string): Promise<{
    totalEarned: number;
    pendingPayout: number;
    lifetimePaid: number;
    byProject: { projectId: string; amount: number }[];
  }> {
    const events = await prisma.revenueEvent.findMany({ where: { userId } });
    const pending = events.filter(e => !e.paidOut).reduce((s, e) => s + e.creatorAmount, 0);
    const paid    = events.filter(e =>  e.paidOut).reduce((s, e) => s + e.creatorAmount, 0);
    const total   = events.reduce((s, e) => s + e.creatorAmount, 0);

    const byProject: Record<string, number> = {};
    for (const e of events) byProject[e.projectId] = (byProject[e.projectId] || 0) + e.creatorAmount;

    return {
      totalEarned: total,
      pendingPayout: pending,
      lifetimePaid: paid,
      byProject: Object.entries(byProject).map(([projectId, amount]) => ({ projectId, amount })),
    };
  }
}
```

---

## Step 4: Earnings Dashboard Component

Write `apps/web/src/components/earnings/EarningsDashboard.tsx`:

```tsx
export function EarningsDashboard() {
  const [earnings, setEarnings] = useState<any>(null);
  const [connectStatus, setConnectStatus] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      api.get("/billing/earnings"),
      api.get("/billing/connect/status"),
    ]).then(([e, c]) => { setEarnings(e.data); setConnectStatus(c.data); });
  }, []);

  async function connectStripe() {
    const { data } = await api.post("/billing/connect/onboard");
    window.location.href = data.url;
  }

  if (!earnings) return null;

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-xl font-bold">Earnings</h2>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total earned", value: `$${earnings.totalEarned.toFixed(2)}`, color: "text-green-400" },
          { label: "Pending payout", value: `$${earnings.pendingPayout.toFixed(2)}`, color: "text-yellow-400" },
          { label: "Lifetime paid", value: `$${earnings.lifetimePaid.toFixed(2)}`, color: "text-blue-400" },
        ].map(m => (
          <div key={m.label} className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold font-mono ${m.color}`}>{m.value}</div>
            <div className="text-xs text-gray-500 mt-1">{m.label}</div>
          </div>
        ))}
      </div>

      {!connectStatus?.connected ? (
        <div className="bg-gray-900 border border-dashed border-gray-700 rounded-xl p-6 text-center">
          <p className="text-gray-400 mb-4 text-sm">Connect your bank account to receive payouts</p>
          <button onClick={connectStripe} className="bg-orange-500 text-white px-6 py-3 rounded-xl font-semibold text-sm">
            Connect Stripe →
          </button>
        </div>
      ) : !connectStatus.payoutsEnabled ? (
        <div className="bg-yellow-950 border border-yellow-800 rounded-xl p-4 text-sm text-yellow-300">
          ⚠️ Your Stripe account is connected but needs more info to enable payouts.
          <button onClick={connectStripe} className="underline ml-2">Complete setup →</button>
        </div>
      ) : (
        <div className="bg-green-950 border border-green-800 rounded-xl p-3 text-sm text-green-300">
          ✓ Payouts enabled — earnings over $10 are sent weekly
        </div>
      )}
    </div>
  );
}
```
