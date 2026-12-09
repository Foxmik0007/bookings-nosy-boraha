import type { BookingRequest } from "@/app/lib/bookings/validation";
import type { BookingPrice } from "@/app/lib/pricing";
import { CHECKOUT_INTEGRATION_ID, CHECKOUT_TTL_SECONDS, getStripe } from "@/app/lib/stripe";

export type CheckoutLink = { sessionId: string; url: string };

function productName(carName: string, days: number, locale: "en" | "fr") {
  const unit = locale === "fr" ? (days === 1 ? "jour" : "jours") : days === 1 ? "day" : "days";
  return `${carName} (${days} ${unit})`;
}

/** Creates the 24h Stripe Checkout Session the payment link points to. */
export async function createCheckoutSession(input: {
  bookingId: string;
  booking: BookingRequest;
  carName: string;
  price: BookingPrice;
  baseUrl: string;
}): Promise<CheckoutLink> {
  const { bookingId, booking, carName, price, baseUrl } = input;
  const session = await getStripe().checkout.sessions.create(
    {
      mode: "payment",
      customer_email: booking.customer.email,
      client_reference_id: bookingId,
      locale: booking.locale,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: booking.currency.toLowerCase(),
            unit_amount: price.unitAmount,
            product_data: {
              name: productName(carName, price.days, booking.locale),
              description: `${booking.startDate} → ${booking.endDate}, pickup ${booking.pickupTime}`,
            },
          },
        },
      ],
      metadata: { booking_id: bookingId },
      payment_intent_data: { metadata: { booking_id: bookingId } },
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_TTL_SECONDS,
      success_url: `${baseUrl}/?payment=success&booking=${bookingId}`,
      cancel_url: `${baseUrl}/?payment=cancelled&booking=${bookingId}`,
      integration_identifier: CHECKOUT_INTEGRATION_ID,
    },
    { idempotencyKey: `checkout/${bookingId}` }
  );
  if (!session.url) {
    await expireCheckoutSession(session.id);
    throw new Error(`Checkout Session ${session.id} has no URL`);
  }
  return { sessionId: session.id, url: session.url };
}

/** Makes a Checkout Session unpayable. Best effort: never throws. */
export async function expireCheckoutSession(sessionId: string) {
  try {
    await getStripe().checkout.sessions.expire(sessionId);
  } catch (err) {
    // Only reachable if the URL leaked; it was never shown or emailed.
    console.error(`expiring checkout session ${sessionId} failed:`, err);
  }
}
