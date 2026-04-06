/**
 * Revenue & Stripe Connect service (spec 18).
 * Handles creator onboarding, earnings calculation, and payouts.
 *
 * Revenue share model:
 *   Gross revenue  → store cut (30%) → net
 *   Net            → platform share (15%) → creator amount (85% of net)
 */
import Stripe from "stripe";
import { prisma } from "../lib/prisma";

const PLATFORM_SHARE = 0.15;   // 15% of net
const STORE_CUT      = 0.30;   // Apple/Google cut

function getStripe(): Stripe | null {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });
}

// ── Stripe Connect onboarding ─────────────────────────────────────────────────

export async function getOrCreateConnectAccount(userId: string, email: string) {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe not configured — add STRIPE_SECRET_KEY to .env");

  let record = await prisma.stripeConnectAccount.findUnique({ where: { userId } });

  if (!record) {
    const account = await stripe.accounts.create({
      type: "express",
      email,
      capabilities: { transfers: { requested: true } },
    });
    record = await prisma.stripeConnectAccount.create({
      data: { userId, stripeAccountId: account.id },
    });
  }

  return record;
}

export async function createOnboardingLink(userId: string, email: string): Promise<string> {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe not configured");

  const record = await getOrCreateConnectAccount(userId, email);
  const baseUrl = process.env.FRONTEND_URL ?? "http://localhost:5173";

  const link = await stripe.accountLinks.create({
    account: record.stripeAccountId,
    refresh_url: `${baseUrl}/settings?tab=earnings&refresh=1`,
    return_url:  `${baseUrl}/settings?tab=earnings&connected=1`,
    type: "account_onboarding",
  });

  return link.url;
}

export async function syncConnectStatus(userId: string): Promise<{ onboardingComplete: boolean; payoutsEnabled: boolean }> {
  const stripe = getStripe();
  const record = await prisma.stripeConnectAccount.findUnique({ where: { userId } });
  if (!record || !stripe) return { onboardingComplete: false, payoutsEnabled: false };

  const account = await stripe.accounts.retrieve(record.stripeAccountId);
  const updated = await prisma.stripeConnectAccount.update({
    where: { userId },
    data: {
      onboardingComplete: account.details_submitted ?? false,
      payoutsEnabled:     account.payouts_enabled    ?? false,
    },
  });

  return { onboardingComplete: updated.onboardingComplete, payoutsEnabled: updated.payoutsEnabled };
}

// ── Earnings summary ──────────────────────────────────────────────────────────

export async function getEarningsSummary(userId: string) {
  const events = await prisma.revenueEvent.findMany({
    where: { userId },
    orderBy: { reportedAt: "desc" },
    take: 500,
  });

  const total        = events.reduce((s, e) => s + e.creatorAmount, 0);
  const unpaid       = events.filter(e => !e.paidOut).reduce((s, e) => s + e.creatorAmount, 0);
  const paid         = total - unpaid;
  const bySource     = events.reduce<Record<string, number>>((acc, e) => {
    acc[e.source] = (acc[e.source] ?? 0) + e.creatorAmount;
    return acc;
  }, {});
  const recent       = events.slice(0, 10);

  return { total, unpaid, paid, bySource, recent };
}

// ── Payout (manual trigger or scheduled cron) ─────────────────────────────────

export async function triggerPayout(userId: string): Promise<string> {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe not configured");

  const record = await prisma.stripeConnectAccount.findUnique({ where: { userId } });
  if (!record?.payoutsEnabled) throw new Error("Complete Stripe onboarding before requesting a payout.");

  const unpaidEvents = await prisma.revenueEvent.findMany({
    where: { userId, paidOut: false },
  });
  if (!unpaidEvents.length) throw new Error("No unpaid earnings to payout.");

  const amountCents = Math.floor(unpaidEvents.reduce((s, e) => s + e.creatorAmount, 0) * 100);
  if (amountCents < 100) throw new Error("Minimum payout is $1.00.");

  const transfer = await stripe.transfers.create({
    amount:      amountCents,
    currency:    "usd",
    destination: record.stripeAccountId,
    metadata:    { userId, eventCount: String(unpaidEvents.length) },
  });

  await prisma.revenueEvent.updateMany({
    where: { id: { in: unpaidEvents.map(e => e.id) } },
    data: { paidOut: true, stripePayoutId: transfer.id },
  });

  return transfer.id;
}

// ── Record revenue (called from IAP webhook etc.) ─────────────────────────────

export async function recordRevenue(opts: {
  projectId: string; userId: string;
  source: "iap" | "ads" | "subscription";
  grossAmount: number; currency?: string;
}) {
  const storeCutAmt    = opts.grossAmount * STORE_CUT;
  const net            = opts.grossAmount - storeCutAmt;
  const platformShare  = net * PLATFORM_SHARE;
  const creatorAmount  = net - platformShare;

  return prisma.revenueEvent.create({
    data: {
      projectId:    opts.projectId,
      userId:       opts.userId,
      source:       opts.source,
      grossAmount:  opts.grossAmount,
      storeCut:     storeCutAmt,
      platformShare,
      creatorAmount,
      currency:     opts.currency ?? "USD",
      reportedAt:   new Date(),
    },
  });
}
