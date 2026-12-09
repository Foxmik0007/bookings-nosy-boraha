import { applyCheckoutEvent } from "@/app/lib/bookings/fulfillment";
import { alertWebhookSecretMismatch } from "@/app/lib/notifications";
import { resolveWebhookEvent } from "@/app/lib/payments/webhookEvent";

/**
 * POST /api/stripe/webhook: the single place where a booking becomes "confirmed".
 *
 * Subscribe the endpoint to checkout.session.completed, .async_payment_succeeded,
 * .async_payment_failed and .expired. Returns 500 on failure so Stripe retries.
 */
export async function POST(request: Request) {
  // Signature verification needs the raw, unparsed body.
  const resolved = await resolveWebhookEvent(await request.text(), request.headers.get("stripe-signature"));
  if (!resolved) return new Response("Invalid signature", { status: 400 });

  const { event, verifiedBy } = resolved;
  if (verifiedBy === "api") await alertWebhookSecretMismatch(event);

  try {
    await applyCheckoutEvent(event);
  } catch (err) {
    console.error(`Stripe webhook ${event.type} (${event.id}) failed:`, err);
    return new Response("Webhook handler failed", { status: 500 });
  }
  return Response.json({ received: true });
}
