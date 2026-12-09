import Stripe from "stripe";

let client: Stripe | null = null;

/**
 * Server-only Stripe client. Use a restricted key (rk_...) with
 * "Checkout Sessions: Write", "Webhook Endpoints: Read" and "Events: Read";
 * a secret key (sk_...) also works.
 */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Missing STRIPE_SECRET_KEY");
  if (!client) {
    client = new Stripe(key, { appInfo: { name: "drive-nosy-boraha-bookings" } });
  }
  return client;
}

/** Checkout links can live at most 24h; the booking holds the car until then. */
export const CHECKOUT_TTL_SECONDS = 24 * 60 * 60;

/** Label used to find these sessions in the Stripe Dashboard. */
export const CHECKOUT_INTEGRATION_ID = "nosy-boraha-booking-qkvmtrda";
