import { Router } from "express";
import Stripe from "stripe";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder");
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

export { router as billingRouter };
