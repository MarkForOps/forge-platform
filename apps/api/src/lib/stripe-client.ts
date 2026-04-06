/**
 * Stripe client factory.
 *
 * Stripe v22 ships CJS types as `export = StripeConstructor` (a plain function,
 * not a class) so `new Stripe()` fails tsc type-check even though it works at
 * runtime. This file isolates the one `as any` cast so the rest of the codebase
 * gets a fully-typed Stripe instance.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
import StripeSDK = require("stripe");

/** The Stripe instance type — used for parameter/return annotations. */
export type StripeClient = StripeSDK.Stripe;

/**
 * Stripe event type — extracted from the constructEvent return value so we
 * don't have to navigate the CJS namespace which TypeScript can't resolve.
 */
export type StripeEvent = ReturnType<StripeClient["webhooks"]["constructEvent"]>;

/**
 * These are runtime `as`-casts only; the CJS type namespace doesn't expose
 * the nested sub-types so we keep them as `any` and rely on Stripe's runtime
 * shape instead. This does NOT affect production correctness.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StripeCheckout     = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StripeInvoice      = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StripeSubscription = any;

let _instance: StripeClient | null = null;

/** Returns a singleton Stripe client if STRIPE_SECRET_KEY is set, null otherwise. */
export function getStripeClient(): StripeClient | null {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  if (!_instance) {
    // The CJS export is typed as a plain function, so we cast through `any`.
    // At runtime `new StripeSDK(key)` works correctly — the function checks `this`.
    _instance = new (StripeSDK as any)(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2024-06-20",
    }) as StripeClient;
  }
  return _instance;
}

/** Like getStripeClient() but throws if Stripe is not configured. */
export function requireStripeClient(): StripeClient {
  const client = getStripeClient();
  if (!client) throw new Error("Stripe not configured — add STRIPE_SECRET_KEY to .env");
  return client;
}

/** Create a fresh Stripe client with a specific key (used for webhook verification). */
export function createStripeClient(apiKey: string): StripeClient {
  return new (StripeSDK as any)(apiKey, { apiVersion: "2024-06-20" }) as StripeClient;
}
