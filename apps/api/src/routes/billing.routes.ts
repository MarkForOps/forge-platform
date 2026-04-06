import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { createStripeClient } from "../lib/stripe-client";
import { prisma } from "../lib/prisma";
import {
  createOnboardingLink, syncConnectStatus,
  getEarningsSummary, triggerPayout, recordRevenue,
} from "../services/revenue.service";

const stripe = createStripeClient(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder");
const router = Router();

const PLANS: Record<string, string> = {
  creator: process.env.STRIPE_CREATOR_PRICE_ID || "",
  pro: process.env.STRIPE_PRO_PRICE_ID || "",
  studio: process.env.STRIPE_STUDIO_PRICE_ID || "",
};

/**
 * POST /billing/checkout
 * Creates a Stripe Checkout session for plan upgrade.
 * Returns { url } — redirect the user to this URL.
 */
router.post("/checkout", requireAuth, async (req, res, next) => {
  try {
    const { plan } = req.body;
    const priceId = PLANS[plan];
    if (!priceId) throw Object.assign(new Error("Invalid plan"), { status: 400 });

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}/dashboard?upgraded=true`,
      cancel_url: `${process.env.FRONTEND_URL}/pricing`,
      metadata: { userId: req.userId! },
    });

    res.json({ url: session.url });
  } catch (err) { next(err); }
});

/**
 * POST /billing/portal
 * Opens the Stripe billing portal so users can manage/cancel subscriptions.
 * Returns { url } — redirect the user to this URL.
 */
router.post("/portal", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user?.stripeCustomerId) {
      throw Object.assign(new Error("No active subscription found"), { status: 404 });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/settings`,
    });

    res.json({ url: session.url });
  } catch (err) { next(err); }
});

// ── Stripe Connect (creator payouts) ──────────────────────────────────────────

router.get("/connect/status", requireAuth, async (req, res, next) => {
  try {
    const record = await prisma.stripeConnectAccount.findUnique({
      where: { userId: req.userId! },
      select: { onboardingComplete: true, payoutsEnabled: true },
    });
    if (!record) return res.json({ connected: false, onboardingComplete: false, payoutsEnabled: false });
    try {
      const synced = await syncConnectStatus(req.userId!);
      return res.json({ connected: true, ...synced });
    } catch { return res.json({ connected: true, ...record }); }
  } catch (err) { next(err); }
});

router.post("/connect/onboard", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { email: true } });
    if (!user) return res.status(404).json({ error: "User not found" });
    const url = await createOnboardingLink(req.userId!, user.email);
    res.json({ url });
  } catch (err: any) {
    if (err.message?.includes("not configured")) return res.status(503).json({ error: err.message });
    next(err);
  }
});

router.get("/earnings", requireAuth, async (req, res, next) => {
  try { res.json(await getEarningsSummary(req.userId!)); } catch (err) { next(err); }
});

router.post("/payout", requireAuth, async (req, res, next) => {
  try { res.json({ transferId: await triggerPayout(req.userId!) }); }
  catch (err: any) { res.status(400).json({ error: err.message }); }
});

router.post("/webhook/revenue", async (req, res, next) => {
  try {
    const { projectId, source, grossAmount, currency } = req.body;
    if (!projectId || !source || !grossAmount)
      return res.status(400).json({ error: "projectId, source, grossAmount required" });
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { userId: true } });
    if (!project) return res.status(404).json({ error: "Project not found" });
    const ev = await recordRevenue({ projectId, userId: project.userId, source, grossAmount: Number(grossAmount), currency });
    res.status(201).json(ev);
  } catch (err) { next(err); }
});

export { router as billingRouter };
