import type Stripe from "stripe";
import { getStripe } from "@/app/lib/stripe";

/** The Checkout events this app subscribes to and handles. */
export const HANDLED_EVENTS: ReadonlySet<string> = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);

export type ResolvedEvent = {
  event: Stripe.Event;
  /** "api" means the signature failed but Stripe confirmed the event: the secret is wrong. */
  verifiedBy: "signature" | "api";
};

function verifySignature(payload: string, signature: string | null): Stripe.Event | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !signature) {
    console.error("Stripe webhook received without STRIPE_WEBHOOK_SECRET or stripe-signature.");
    return null;
  }
  try {
    return getStripe().webhooks.constructEvent(payload, signature, secret);
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", (err as Error).message);
    return null;
  }
}

/**
 * Fallback when the signature does not verify: trust only an event that
 * Stripe itself returns for the claimed id (authenticated with our secret
 * key). Forged bodies fail because the id does not exist in our account.
 * Cheap pre-checks avoid an API call for junk requests.
 */
async function fetchFromStripe(payload: string): Promise<Stripe.Event | null> {
  let claimed: { id?: unknown; type?: unknown };
  try {
    claimed = JSON.parse(payload);
  } catch {
    return null;
  }
  if (
    typeof claimed.id !== "string" ||
    !/^evt_[A-Za-z0-9]+$/.test(claimed.id) ||
    typeof claimed.type !== "string" ||
    !HANDLED_EVENTS.has(claimed.type)
  ) {
    return null;
  }
  try {
    const event = await getStripe().events.retrieve(claimed.id);
    return HANDLED_EVENTS.has(event.type) ? event : null;
  } catch {
    return null;
  }
}

/** Returns a trusted event, or null if the request must be rejected. */
export async function resolveWebhookEvent(payload: string, signature: string | null): Promise<ResolvedEvent | null> {
  const verified = verifySignature(payload, signature);
  if (verified) return { event: verified, verifiedBy: "signature" };

  const recovered = await fetchFromStripe(payload);
  return recovered ? { event: recovered, verifiedBy: "api" } : null;
}
