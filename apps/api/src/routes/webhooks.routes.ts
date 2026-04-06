import { Router, Request, Response } from "express";
import { BillingService } from "../services/billing.service";
import { createStripeClient, StripeEvent } from "../lib/stripe-client";

const stripe = createStripeClient(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder");
const router = Router();

/**
 * POST /webhooks/stripe
 * Receives raw Stripe webhook events, verifies the signature,
 * and delegates to BillingService for handling.
 * NOTE: Registered BEFORE express.json() in index.ts so the raw body is preserved.
 */
router.post("/stripe", async (req: Request, res: Response) => {
  const sig = req.headers["stripe-signature"] as string | undefined;
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!sig || !secret) {
    return res.status(400).json({ error: "Missing Stripe signature or webhook secret" });
  }

  let event: StripeEvent;
  try {
    event = stripe.webhooks.constructEvent(req.body as Buffer, sig, secret);
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", err);
    return res.status(400).json({ error: "Invalid signature" });
  }

  try {
    await BillingService.handleWebhook(event);
    res.json({ received: true });
  } catch (err) {
    console.error("Webhook handler error:", err);
    res.status(500).json({ error: "Webhook processing failed" });
  }
});

export { router as webhooksRouter };
