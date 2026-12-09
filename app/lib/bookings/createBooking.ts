import { BookingError } from "@/app/lib/api/errors";
import * as repo from "@/app/lib/bookings/repository";
import type { BookingRequest } from "@/app/lib/bookings/validation";
import { sendPaymentLink } from "@/app/lib/notifications";
import { checkPaymentReadiness } from "@/app/lib/paymentReadiness";
import { createCheckoutSession, expireCheckoutSession, type CheckoutLink } from "@/app/lib/payments/checkout";
import { priceBooking } from "@/app/lib/pricing";

export type CreatedBooking = { bookingId: string; checkoutUrl: string };

/**
 * Books a car and emails the payment link. Fails closed: the link is only
 * returned once every step succeeded; on any failure the Stripe session is
 * expired and the booking cancelled, and a BookingError is thrown.
 *
 * Round trips on success: [readiness ‖ car ‖ conflict] → insert → Stripe → email → update.
 */
export async function createBooking(booking: BookingRequest, baseUrl: string): Promise<CreatedBooking> {
  // Independent reads run in parallel.
  const [readiness, car, taken] = await Promise.all([
    checkPaymentReadiness(baseUrl),
    repo.findActiveCar(booking.carId),
    repo.hasOverlappingBooking(booking.carId, booking.startDate, booking.endDate),
  ]);

  if (!readiness.ready) {
    console.error("Booking refused, online payments are NOT ready:\n- " + readiness.problems.join("\n- "));
    throw new BookingError("PAYMENTS_UNAVAILABLE");
  }
  if (!car) throw new BookingError("CAR_NOT_FOUND");
  if (taken) throw new BookingError("DATE_CONFLICT");

  // The price is always recomputed here; the client total is display-only.
  const price = priceBooking(car.dailyRateEur, booking.startDate, booking.endDate, booking.currency);
  const bookingId = await repo.insertPendingBooking(booking, price.total);

  let checkout: CheckoutLink;
  try {
    checkout = await createCheckoutSession({ bookingId, booking, carName: car.name, price, baseUrl });
  } catch (err) {
    console.error(`Stripe checkout setup failed for booking ${bookingId}:`, err);
    await releaseFailedBooking(bookingId);
    throw new BookingError("PAYMENT_SETUP_FAILED");
  }

  try {
    await sendPaymentLink({ bookingId, booking, carName: car.name, price, checkoutUrl: checkout.url });
  } catch (err) {
    console.error(`payment link email failed for booking ${bookingId}:`, err);
    await releaseFailedBooking(bookingId, checkout.sessionId);
    throw new BookingError("EMAIL_FAILED");
  }

  try {
    await repo.markPaymentLinkSent(bookingId, checkout.sessionId);
  } catch (err) {
    // The email is out and the webhook finds the booking via metadata.booking_id,
    // so the customer can still pay and be confirmed: log, don't fail.
    console.error(`booking ${bookingId}:`, err);
  }

  return { bookingId, checkoutUrl: checkout.url };
}

/** Nobody can pay for a booking we could not complete: kill the link, free the dates. */
async function releaseFailedBooking(bookingId: string, checkoutSessionId?: string) {
  if (checkoutSessionId) await expireCheckoutSession(checkoutSessionId);
  try {
    await repo.cancelPendingBooking(bookingId);
  } catch (err) {
    console.error(`cancelling booking ${bookingId} failed:`, err);
  }
}
