import { prisma } from "../lib/prisma";
import { Plan } from "@prisma/client";
import {
  createStripeClient, StripeEvent, StripeCheckout, StripeInvoice, StripeSubscription,
} from "../lib/stripe-client";

const stripe = createStripeClient(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder");

/** Credit grants per plan on subscription renewal */
const PLAN_CREDITS: Record<string, number> = {
  FREE: 25,
  CREATOR: 500,
  PRO: 2000,
  STUDIO: 999999,
};

/**
 * BillingService — handles Stripe webhook events and plan upgrades.
 * Called by the webhooks route after signature verification.
 */
export class BillingService {
  /**
   * Handle a verified Stripe webhook event.
   * Updates plan, credits, and Stripe IDs on the user record.
   */
  static async handleWebhook(event: StripeEvent): Promise<void> {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as StripeCheckout;
        const userId = session.metadata?.userId;
        if (!userId) return;

        const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
        const priceId = subscription.items.data[0].price.id;
        const plan = await BillingService.planFromPriceId(priceId);

        await prisma.user.update({
          where: { id: userId },
          data: {
            plan,
            stripeCustomerId: session.customer as string,
            stripeSubId: session.subscription as string,
            creditsRemaining: PLAN_CREDITS[plan],
          },
        });
        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as StripeInvoice;
        const customerId = invoice.customer as string;
        const user = await prisma.user.findFirst({ where: { stripeCustomerId: customerId } });
        if (!user) return;

        // Monthly credit renewal
        await prisma.user.update({
          where: { id: user.id },
          data: { creditsRemaining: PLAN_CREDITS[user.plan] },
        });
        await prisma.creditTransaction.create({
          data: {
            userId: user.id,
            amount: PLAN_CREDITS[user.plan],
            type: "MONTHLY_GRANT",
            description: `Monthly credit renewal for ${user.plan} plan`,
          },
        });
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as StripeSubscription;
        const user = await prisma.user.findFirst({ where: { stripeSubId: sub.id } });
        if (!user) return;
        await prisma.user.update({
          where: { id: user.id },
          data: { plan: Plan.FREE, creditsRemaining: 25, stripeSubId: null },
        });
        break;
      }
    }
  }

  /** Map Stripe price ID → internal Plan enum value */
  static async planFromPriceId(priceId: string): Promise<Plan> {
    const map: Record<string, Plan> = {
      [process.env.STRIPE_CREATOR_PRICE_ID || ""]: Plan.CREATOR,
      [process.env.STRIPE_PRO_PRICE_ID || ""]: Plan.PRO,
      [process.env.STRIPE_STUDIO_PRICE_ID || ""]: Plan.STUDIO,
    };
    return map[priceId] ?? Plan.FREE;
  }
}
