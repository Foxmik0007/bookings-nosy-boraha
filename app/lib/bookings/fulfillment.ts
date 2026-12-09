import type Stripe from "stripe";
import * as repo from "@/app/lib/bookings/repository";
import { sendBookingConfirmed } from "@/app/lib/notifications";

/**
 * Applies a trusted Stripe Checkout event to the booking it belongs to.
 * Every step is idempotent, so Stripe retries finish the job without
 * double-confirming or double-emailing. Throws to make Stripe retry.
 */
export async function applyCheckoutEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      // Delayed payment methods complete while still unpaid: wait for async_payment_succeeded.
      if (event.data.object.payment_status !== "unpaid") await confirmPaidSession(event.data.object);
      return;
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      await releaseUnpaidSession(event.data.object, event.type);
      return;
    default:
      return;
  }
}

function bookingIdOf(session: Stripe.Checkout.Session): string | null {
  return session.metadata?.booking_id || session.client_reference_id || null;
}

function paymentIntentIdOf(session: Stripe.Checkout.Session): string | null {
  return typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
}

/** Happy path: 1 write (confirm + read back with car) → emails → 1 write. */
async function confirmPaidSession(session: Stripe.Checkout.Session) {
  const bookingId = bookingIdOf(session);
  if (!bookingId) {
    console.warn(`Checkout Session ${session.id} has no booking_id; ignoring.`);
    return;
  }

  let booking = await repo.confirmPendingBooking(bookingId, {
    checkoutSessionId: session.id,
    paymentIntentId: paymentIntentIdOf(session),
  });

  if (!booking) {
    // Not pending: a retry, an unknown id, or a cancelled booking.
    booking = await repo.findBookingWithCar(bookingId);
    if (!booking) {
      console.error(`Paid Checkout Session ${session.id} references unknown booking ${bookingId}.`);
      return;
    }
    if (booking.status === "cancelled") {
      // Do not silently re-book released dates: flag it for manual handling.
      console.error(
        `ACTION NEEDED: booking ${bookingId} was paid (payment ${paymentIntentIdOf(session)}) but is cancelled. Refund or rebook manually.`
      );
      return;
    }
    if (booking.status !== "confirmed") {
      throw new Error(`booking ${bookingId} could not be confirmed (check SUPABASE_SERVICE_ROLE_KEY)`);
    }
  }

  if (booking.confirmation_sent_at) return;

  await sendBookingConfirmed(booking);
  try {
    await repo.markConfirmationSent(bookingId);
  } catch (err) {
    // Emails are idempotent per booking, so a later retry would not duplicate them.
    console.error(`booking ${bookingId}:`, err);
  }
}

/** Frees the dates of a still-unpaid booking tied to this exact session. */
async function releaseUnpaidSession(session: Stripe.Checkout.Session, reason: string) {
  const bookingId = bookingIdOf(session);
  if (!bookingId) return;
  if (await repo.cancelPendingBooking(bookingId, session.id)) {
    console.log(`booking ${bookingId} released (${reason}).`);
  }
}
