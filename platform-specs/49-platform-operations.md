# AGENT SPEC: Platform Admin Dashboard
**Agent Name:** admin-dashboard-agent
**Reads:** existing backend API + database schema
**Writes:** Admin-only routes, admin UI, platform metrics, moderation tools
**Depends On:** 09-backend-api.md, 10-database.md, 17-analytics.md complete

---

## What This Builds

You are the platform owner. You need visibility into what's happening
across all designers and games — health metrics, revenue, content flags,
user management — without going into the database directly.

---

## Step 1: Admin Auth Middleware

Add to `apps/api/src/middleware/admin.middleware.ts`:

```typescript
/**
 * Protects admin routes. Admin user IDs are set via environment variable.
 * Never expose admin routes to regular users.
 */
export function requireAdmin(req: any, res: any, next: any): void {
  const adminIds = (process.env.ADMIN_USER_IDS ?? "").split(",").map(s => s.trim());
  if (!adminIds.includes(req.userId ?? "")) {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
}
```

Add to `.env.example`:
```
ADMIN_USER_IDS=          # Comma-separated user IDs of platform admins (your account ID)
```

---

## Step 2: Admin API Routes

Write `apps/api/src/routes/admin.routes.ts`:

```typescript
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { requireAdmin } from "../middleware/admin.middleware";
import { prisma } from "../../../packages/database/src";

const router = Router();
router.use(requireAuth, requireAdmin); // All admin routes require auth + admin

/** GET /admin/overview — platform-wide metrics */
router.get("/overview", async (req, res, next) => {
  try {
    const [
      totalUsers, totalProjects, publishedProjects,
      totalRevenue, newUsersThisWeek, activeProjectsThisWeek
    ] = await Promise.all([
      prisma.user.count(),
      prisma.project.count(),
      prisma.project.count({ where: { status: "PUBLISHED" } }),
      prisma.revenueEvent.aggregate({ _sum: { grossAmount: true } }),
      prisma.user.count({ where: { createdAt: { gte: new Date(Date.now() - 7*86400000) } } }),
      prisma.analyticsEvent.groupBy({
        by: ["projectId"],
        where: { timestamp: { gte: new Date(Date.now() - 7*86400000) } },
      }).then(r => r.length),
    ]);

    res.json({
      users: { total: totalUsers, newThisWeek: newUsersThisWeek },
      projects: { total: totalProjects, published: publishedProjects, activeThisWeek: activeProjectsThisWeek },
      revenue: { gross: totalRevenue._sum.grossAmount ?? 0 },
    });
  } catch (err) { next(err); }
});

/** GET /admin/users — list all users with plan and project count */
router.get("/users", async (req, res, next) => {
  try {
    const { page = "1", search } = req.query as Record<string, string>;
    const PAGE = 50;
    const users = await prisma.user.findMany({
      where: search ? { email: { contains: search, mode: "insensitive" } } : {},
      skip: (parseInt(page) - 1) * PAGE,
      take: PAGE,
      select: {
        id: true, email: true, plan: true, createdAt: true,
        _count: { select: { projects: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ users });
  } catch (err) { next(err); }
});

/** GET /admin/projects — list all projects with status */
router.get("/projects", async (req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, title: true, genre: true, status: true,
        createdAt: true, userId: true,
        user: { select: { email: true } },
      }
    });
    res.json({ projects });
  } catch (err) { next(err); }
});

/** GET /admin/flags — content moderation flags needing review */
router.get("/flags", async (req, res, next) => {
  try {
    const flags = await prisma.contentStrike.findMany({
      where: { severity: { in: ["warning", "strike"] } },
      orderBy: { issuedAt: "desc" },
      take: 50,
      include: {
        // Include user info for context
      }
    });
    res.json({ flags });
  } catch (err) { next(err); }
});

/** POST /admin/users/:id/suspend — suspend a user account */
router.post("/users/:id/suspend", async (req, res, next) => {
  try {
    const { reason } = req.body;
    await prisma.user.update({
      where: { id: req.params.id },
      data: { suspended: true, suspendedReason: reason }
    });
    res.json({ suspended: true });
  } catch (err) { next(err); }
});

/** POST /admin/marketplace/:id/approve — approve a marketplace template */
router.post("/marketplace/:id/approve", async (req, res, next) => {
  try {
    await prisma.marketplaceTemplate.update({
      where: { id: req.params.id },
      data: { isApproved: true, isPublished: true, publishedAt: new Date() }
    });
    res.json({ approved: true });
  } catch (err) { next(err); }
});

export { router as adminRouter };
```

---

## Step 3: Admin UI

Write `apps/web/src/pages/Admin.tsx`:

```tsx
// Only accessible to admin users — guarded by role check

export function AdminDashboard() {
  const [overview, setOverview] = useState<any>(null);
  const [tab, setTab] = useState<"overview"|"users"|"projects"|"flags"|"marketplace">("overview");

  useEffect(() => {
    api.get("/admin/overview").then(r => setOverview(r.data));
  }, []);

  const TABS = ["overview","users","projects","flags","marketplace"];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Admin header */}
      <div className="bg-red-950 border-b border-red-900 px-6 py-3 flex items-center gap-3">
        <span className="text-xs bg-red-700 text-red-200 px-2 py-0.5 rounded font-bold uppercase">Admin</span>
        <span className="text-sm font-medium">FORGE Platform Dashboard</span>
      </div>

      {/* Tab nav */}
      <div className="flex gap-1 p-4 border-b border-gray-800">
        {TABS.map(t => (
          <button key={t}
            onClick={() => setTab(t as any)}
            className={`px-4 py-2 rounded-lg text-sm capitalize transition-colors ${
              tab === t ? "bg-gray-800 text-white" : "text-gray-500 hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="p-6">
        {tab === "overview" && overview && (
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: "Total users", value: overview.users.total, sub: `+${overview.users.newThisWeek} this week` },
              { label: "Published games", value: overview.projects.published, sub: `${overview.projects.total} total` },
              { label: "Active games (7d)", value: overview.projects.activeThisWeek, sub: "unique games with sessions" },
              { label: "Gross revenue", value: `$${overview.revenue.gross.toFixed(0)}`, sub: "all time" },
            ].map(m => (
              <div key={m.label}
                className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                <div className="text-2xl font-bold font-mono mb-1">{m.value}</div>
                <div className="text-xs text-gray-400">{m.label}</div>
                <div className="text-xs text-gray-600 mt-1">{m.sub}</div>
              </div>
            ))}
          </div>
        )}

        {tab === "flags" && <AdminFlags />}
        {tab === "marketplace" && <AdminMarketplaceQueue />}
        {tab === "users" && <AdminUserList />}
      </div>
    </div>
  );
}
```

---

## Completion Status

Write `admin-dashboard-agent-complete.json`:
```json
{
  "agent": "admin-dashboard-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "adminProtection": "ADMIN_USER_IDS env var — only listed IDs can access",
  "capabilities": [
    "Platform-wide metrics overview",
    "User list with search and suspend",
    "Project list with status",
    "Content moderation queue",
    "Marketplace template approval"
  ],
  "route": "/admin — protected, admin-only"
}
```

---

# AGENT SPEC: Billing Management & Plan Upgrade Flows
**Agent Name:** billing-management-agent
**Reads:** existing Stripe integration + 16-platform-ui-screens.md
**Writes:** Billing portal, plan comparison page, upgrade/downgrade flows, invoice history
**Depends On:** 20-hosting-deployment.md (Stripe webhook) complete

---

## What This Builds

The settings screen currently has a plan badge but no way to change it.
This spec adds the full billing management experience:
upgrade, downgrade, cancel, view invoices, update payment method.

---

## Step 1: Stripe Billing Portal

The simplest billing management is Stripe's hosted portal — no code needed for the UI.

Add to `apps/api/src/routes/billing.routes.ts`:

```typescript
/** POST /billing/portal — redirect to Stripe's hosted billing portal */
router.post("/portal", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user?.stripeCustomerId) {
      return res.status(400).json({ error: "No billing account found" });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/settings?tab=billing`,
    });

    res.json({ url: session.url });
  } catch (err) { next(err); }
});
```

In the Settings page:
```tsx
async function openBillingPortal() {
  const { data } = await api.post("/billing/portal");
  window.location.href = data.url; // Stripe handles everything
}
```

---

## Step 2: Plan Comparison Component

Write `apps/web/src/components/billing/PlanComparison.tsx`:

```tsx
const PLANS = [
  {
    id: "FREE", name: "Free", price: 0, period: null,
    features: ["1 game", "Web export only", "25 AI credits/month"],
    cta: "Current plan", disabled: true,
  },
  {
    id: "CREATOR", name: "Creator", price: 19, period: "month",
    features: ["Unlimited games", "Android + Web", "500 AI credits/month", "15% revenue share"],
    cta: "Upgrade", highlight: true,
  },
  {
    id: "PRO", name: "Pro", price: 79, period: "month",
    features: ["Everything in Creator", "Your own dev account", "0% revenue share", "Priority builds"],
    cta: "Upgrade to Pro",
  },
  {
    id: "STUDIO", name: "Studio", price: 299, period: "month",
    features: ["Everything in Pro", "5 team seats", "Template marketplace", "Dedicated support"],
    cta: "Contact sales",
  },
];

export function PlanComparison({ currentPlan }: { currentPlan: string }) {
  async function handleUpgrade(planId: string) {
    if (planId === "STUDIO") {
      window.location.href = "mailto:sales@yourplatform.com";
      return;
    }
    // Create Stripe Checkout session
    const { data } = await api.post("/billing/checkout", { plan: planId });
    window.location.href = data.url;
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      {PLANS.map(plan => {
        const isCurrent = plan.id === currentPlan;
        return (
          <div key={plan.id}
            className={`p-4 rounded-xl border ${
              plan.highlight ? "border-orange-500 bg-orange-950/30" :
              isCurrent ? "border-green-700 bg-green-950/30" :
              "border-gray-800 bg-gray-900"
            }`}
          >
            <div className="font-bold mb-0.5">{plan.name}</div>
            <div className="text-xl font-bold font-mono mb-3">
              {plan.price === 0 ? "Free" : `$${plan.price}/mo`}
            </div>
            <ul className="space-y-1 mb-4">
              {plan.features.map(f => (
                <li key={f} className="text-xs text-gray-400 flex gap-2">
                  <span className="text-green-400">✓</span>{f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => !isCurrent && !plan.disabled && handleUpgrade(plan.id)}
              disabled={isCurrent}
              className={`w-full py-2 rounded-lg text-sm font-semibold transition-colors ${
                isCurrent ? "bg-green-900 text-green-300 cursor-default" :
                plan.highlight ? "bg-orange-500 hover:bg-orange-400 text-white" :
                "bg-gray-800 hover:bg-gray-700 text-gray-300"
              }`}
            >
              {isCurrent ? "Current plan" : plan.cta}
            </button>
          </div>
        );
      })}
    </div>
  );
}
```

---

## Completion Status

Write `billing-management-agent-complete.json`:
```json
{
  "agent": "billing-management-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "stripePortal": "Hosted Stripe portal for invoice history, card updates, cancellation",
  "planComparison": "Visual plan cards with upgrade CTAs",
  "upgradeFlow": "Stripe Checkout session → webhook updates plan in DB",
  "downgradeFlow": "Via Stripe portal — takes effect at period end"
}
```

---

# AGENT SPEC: Referral & Affiliate System
**Agent Name:** referral-agent
**Reads:** existing user model + backend API + email service
**Writes:** Referral code generation, tracking, reward attribution
**Depends On:** 09-backend-api.md, 10-database.md complete

---

## What This Builds

Every designer gets a referral link. When someone signs up via their link
and upgrades to a paid plan, the referrer gets a reward (one free month
or a cash credit). This is the cheapest reliable user acquisition channel.

---

## Step 1: Database Schema

Add to Prisma schema:

```prisma
model ReferralCode {
  id          String   @id @default(cuid())
  userId      String   @unique
  code        String   @unique  // e.g. "ALEXGAMES"
  uses        Int      @default(0)
  earnings    Float    @default(0)
  createdAt   DateTime @default(now())
}

model Referral {
  id            String   @id @default(cuid())
  referrerId    String                         // Who referred
  referredId    String                         // Who was referred
  code          String
  signedUpAt    DateTime @default(now())
  convertedAt   DateTime?                      // When they paid
  rewardedAt    DateTime?                      // When referrer was rewarded
  rewardAmount  Float?
}
```

---

## Step 2: Referral API

Add to `apps/api/src/routes/referral.routes.ts`:

```typescript
/** GET /referral/my-code — get or create the user's referral code */
router.get("/my-code", requireAuth, async (req, res, next) => {
  try {
    let code = await prisma.referralCode.findUnique({ where: { userId: req.userId! } });
    if (!code) {
      // Generate a code from the user's name/email
      const user = await prisma.user.findUnique({ where: { id: req.userId! } });
      const base = (user?.email.split("@")[0] ?? "user").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
      const suffix = Math.floor(Math.random() * 100);
      code = await prisma.referralCode.create({
        data: { userId: req.userId!, code: `${base}${suffix}` }
      });
    }
    const referralUrl = `${process.env.FRONTEND_URL}/signup?ref=${code.code}`;
    res.json({ code: code.code, url: referralUrl, uses: code.uses, earnings: code.earnings });
  } catch (err) { next(err); }
});

/** POST /referral/signup — called during sign-up if ref param present */
router.post("/signup", async (req, res) => {
  const { code, newUserId } = req.body;
  const refCode = await prisma.referralCode.findUnique({ where: { code } });
  if (!refCode) return res.json({ ok: false });

  await prisma.referral.create({
    data: { referrerId: refCode.userId, referredId: newUserId, code }
  });
  await prisma.referralCode.update({
    where: { code },
    data: { uses: { increment: 1 } }
  });
  res.json({ ok: true });
});
```

Wire into sign-up flow — if `ref` query param exists, call this endpoint after account creation.

Wire into Stripe webhook — when `customer.subscription.created` fires for a referred user,
check for a Referral record and credit the referrer with one free month.

---

## Completion Status

Write `referral-agent-complete.json`:
```json
{
  "agent": "referral-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "rewardTrigger": "Referred user upgrades to paid plan",
  "reward": "One free month of Creator plan for referrer",
  "referralUrl": "{FRONTEND_URL}/signup?ref={CODE}",
  "tracking": "Stored in Referral table, attributed via Stripe webhook"
}
```

---

# AGENT SPEC: Tax Compliance
**Agent Name:** tax-compliance-agent
**Reads:** existing Stripe integration + billing routes
**Writes:** Tax configuration, VAT collection for EU, tax invoice generation
**Depends On:** 20-hosting-deployment.md complete

---

## What This Builds

If you sell subscriptions to EU customers you must collect VAT.
Australian customers pay GST. This spec configures Stripe Tax
to handle collection automatically and generates proper tax invoices.

---

## Step 1: Enable Stripe Tax

In Stripe Dashboard: Settings → Tax → Enable automatic tax collection.
Add your business address and tax registration numbers.

Add to Stripe Checkout session creation (in billing.routes.ts):
```typescript
const session = await stripe.checkout.sessions.create({
  // ...existing params...
  automatic_tax: { enabled: true },
  tax_id_collection: { enabled: true },  // Lets B2B customers add VAT ID
  customer_update: { address: "auto" },  // Required for tax to work
});
```

---

## Step 2: Tax Registration Reference

Write `docs/tax-registration-guide.md`:

```markdown
# Tax Registration Reference

## When You Need to Register

Register for VAT/GST when your revenue from that jurisdiction exceeds the threshold.
As of 2025 (verify current thresholds):

| Jurisdiction | Threshold | Registration |
|---|---|---|
| EU (each country) | €10,000 combined EU revenue | EU OSS at oss.europa.eu |
| UK | £85,000 | HMRC VAT registration |
| Australia | AUD $75,000 | ATO GST registration |
| Canada | CAD $30,000 | CRA GST/HST registration |
| US | Varies by state | Economic nexus per state |

## Using Stripe Tax

Once enabled, Stripe automatically:
- Detects customer location from billing address
- Applies correct VAT/GST rate
- Includes tax on invoice
- Generates tax reports for filing

## Filing

Export tax reports from Stripe Dashboard → Tax → Reports monthly.
Use these to complete your VAT/GST returns.
Consider a tax accountant familiar with digital services once revenue exceeds $50K.
```

---

## Completion Status

Write `tax-compliance-agent-complete.json`:
```json
{
  "agent": "tax-compliance-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "stripeTaxEnabled": true,
  "vatCollection": "Automatic via Stripe Tax",
  "taxInvoices": "Stripe generates compliant invoices automatically",
  "manualStep": "Add business address and tax registration numbers in Stripe Dashboard → Settings → Tax",
  "legalNote": "Consult a tax accountant before operating in the EU"
}
```
