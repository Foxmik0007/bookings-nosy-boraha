import type Stripe from "stripe";
import { isSupportedCurrency } from "@/app/lib/booking";
import {
  bookingConfirmedEmail,
  paymentLinkEmail,
  staffPaidNotification,
  type BookingEmailData,
} from "@/app/lib/bookingEmails";
import type { BookingWithCar } from "@/app/lib/bookings/repository";
import type { BookingRequest } from "@/app/lib/bookings/validation";
import { rentalDays } from "@/app/lib/dates";
import { sendEmail } from "@/app/lib/mailer";
import type { BookingPrice } from "@/app/lib/pricing";

const staffEmail = () => process.env.STAFF_NOTIFICATION_EMAIL?.trim() || null;

function fromStoredBooking(booking: BookingWithCar): BookingEmailData {
  return {
    bookingId: booking.id,
    fullName: booking.full_name,
    email: booking.email,
    carName: booking.car_name,
    startDate: booking.start_date,
    endDate: booking.end_date,
    pickupTime: booking.pickup_time,
    days: rentalDays(booking.start_date, booking.end_date),
    total: Number(booking.amount_total ?? 0),
    currency: isSupportedCurrency(booking.currency) ? booking.currency : "EUR",
    locale: booking.locale === "fr" ? "fr" : "en",
    phone: booking.phone,
    hotel: booking.hotel,
    additionalInfo: booking.additional_info,
  };
}

/** Emails the payment link. Throws if the customer cannot be reached. */
export async function sendPaymentLink(input: {
  bookingId: string;
  booking: BookingRequest;
  carName: string;
  price: BookingPrice;
  checkoutUrl: string;
}) {
  const { bookingId, booking, carName, price, checkoutUrl } = input;
  await sendEmail(
    paymentLinkEmail(
      {
        bookingId,
        fullName: booking.customer.fullName,
        email: booking.customer.email,
        carName,
        startDate: booking.startDate,
        endDate: booking.endDate,
        pickupTime: booking.pickupTime,
        days: price.days,
        total: price.total,
        currency: booking.currency,
        locale: booking.locale,
      },
      checkoutUrl
    )
  );
}

/**
 * Sends the customer confirmation and the team heads-up in parallel.
 * Throws only if the customer email fails (so Stripe retries); a retry does
 * not duplicate the team email thanks to Resend idempotency keys.
 */
export async function sendBookingConfirmed(booking: BookingWithCar) {
  const data = fromStoredBooking(booking);
  const staff = staffEmail();
  const [customer, team] = await Promise.allSettled([
    sendEmail(bookingConfirmedEmail(data)),
    staff ? sendEmail(staffPaidNotification(data, staff)) : Promise.resolve(),
  ]);
  if (team.status === "rejected") {
    console.error(`staff notification failed for booking ${booking.id}:`, team.reason);
  }
  if (customer.status === "rejected") throw customer.reason;
}

/** Tells the team that STRIPE_WEBHOOK_SECRET is wrong. Best effort: never throws. */
export async function alertWebhookSecretMismatch(event: Stripe.Event) {
  console.error(
    `ACTION NEEDED: STRIPE_WEBHOOK_SECRET does not match the Stripe endpoint's signing secret. ` +
      `Event ${event.id} was verified through the Stripe API instead. Update the secret and redeploy.`
  );
  const to = staffEmail();
  if (!to) return;
  const text =
    `A genuine Stripe event (${event.id}, ${event.type}) failed signature verification, so STRIPE_WEBHOOK_SECRET ` +
    `does not match the webhook endpoint's signing secret. The event was verified through the Stripe API and ` +
    `processed normally, but please copy the endpoint's signing secret (Stripe Dashboard → Developers → Webhooks) ` +
    `into STRIPE_WEBHOOK_SECRET and redeploy.`;
  try {
    await sendEmail({
      to,
      subject: "[Action needed] Stripe webhook secret is wrong",
      text,
      html: `<p>${text.replace(/[<>&]/g, "")}</p>`,
      // One alert per event: retries are deduplicated and the body never differs for a key.
      idempotencyKey: `webhook-secret-mismatch/${event.id}`,
    });
  } catch (err) {
    console.error("staff alert email failed:", err);
  }
}
