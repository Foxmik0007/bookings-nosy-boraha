import type Stripe from "stripe";
import {
  bookingConfirmedEmail,
  staffPaidNotification,
  type BookingEmailData,
} from "@/app/lib/bookingEmails";
import { isSupportedCurrency } from "@/app/lib/booking";
import { rentalDays } from "@/app/lib/dates";
import { sendEmail } from "@/app/lib/mailer";
import { getStripe } from "@/app/lib/stripe";
import { getSupabaseAdmin } from "@/app/lib/supabase/admin";
import type { DbBooking } from "@/app/lib/supabase/types";

/**
 * Stripe webhook: the single place where a booking becomes "confirmed".
 *
 * Subscribe the endpoint (https://<app>/api/stripe/webhook) to:
 *   checkout.session.completed
 *   checkout.session.async_payment_succeeded
 *   checkout.session.async_payment_failed
 *   checkout.session.expired
 *
 * Every step is idempotent, so Stripe retries (we return 500 on failure)
 * finish the job without double-confirming or double-emailing.
 *
 * If the signature does not verify (e.g. a wrong STRIPE_WEBHOOK_SECRET), the
 * event is re-fetched from the Stripe API and processed if it is genuine, so
 * a configuration mistake can never leave a paid booking unconfirmed.
 */
const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");

  // Signature verification needs the raw, unparsed body.
  const payload = await request.text();
  let event: Stripe.Event | null = null;
  if (secret && signature) {
    try {
      event = getStripe().webhooks.constructEvent(payload, signature, secret);
    } catch (err) {
      console.error("Stripe webhook signature verification failed:", (err as Error).message);
    }
  } else {
    console.error("Stripe webhook received without STRIPE_WEBHOOK_SECRET or stripe-signature.");
  }

  if (!event) {
    // A misconfigured secret must never lose a paid booking. If the event
    // really exists in our Stripe account, process the copy fetched from the
    // API (authenticated with our secret key) and alert the team.
    event = await recoverEventFromStripe(payload);
    if (!event) {
      return new Response("Invalid signature", { status: 400 });
    }
  }

  try {
    await handleEvent(event);
  } catch (err) {
    console.error(`Stripe webhook ${event.type} (${event.id}) failed:`, err);
    return new Response("Webhook handler failed", { status: 500 });
  }

  return Response.json({ received: true });
}

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      // Delayed payment methods complete while still unpaid; wait for
      // async_payment_succeeded in that case.
      if (session.payment_status === "unpaid") break;
      await confirmBooking(session);
      break;
    }
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      await releaseBooking(event.data.object, event.type);
      break;
    }
    default:
      break;
  }
}

/**
 * Fallback for requests whose signature did not verify. Only events we handle
 * and that Stripe itself returns for the given id are trusted; forged bodies
 * are rejected because the id does not exist in our account.
 */
async function recoverEventFromStripe(payload: string): Promise<Stripe.Event | null> {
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

  let event: Stripe.Event;
  try {
    event = await getStripe().events.retrieve(claimed.id);
  } catch {
    return null;
  }
  if (!HANDLED_EVENTS.has(event.type)) return null;

  console.error(
    `ACTION NEEDED: STRIPE_WEBHOOK_SECRET does not match the Stripe endpoint's signing secret. ` +
      `Event ${event.id} was verified through the Stripe API instead. Update the secret and redeploy.`
  );
  await alertStaff(
    "Stripe webhook secret is wrong",
    `A genuine Stripe event (${event.id}, ${event.type}) failed signature verification, so STRIPE_WEBHOOK_SECRET ` +
      `does not match the webhook endpoint's signing secret. The event was verified through the Stripe API and ` +
      `processed normally, but please copy the endpoint's signing secret (Stripe Dashboard → Developers → Webhooks) ` +
      `into STRIPE_WEBHOOK_SECRET and redeploy.`,
    // One alert per event: Stripe retries of the same event are deduplicated,
    // and the body is identical for a given key (Resend rejects mismatches).
    `webhook-secret-mismatch/${event.id}`
  );
  return event;
}

async function alertStaff(subject: string, text: string, idempotencyKey: string) {
  const staffEmail = process.env.STAFF_NOTIFICATION_EMAIL;
  if (!staffEmail) return;
  try {
    await sendEmail({
      to: staffEmail,
      subject: `[Action needed] ${subject}`,
      text,
      html: `<p>${text.replace(/[<>&]/g, "")}</p>`,
      idempotencyKey,
    });
  } catch (err) {
    console.error("staff alert email failed:", err);
  }
}

function bookingIdFrom(session: Stripe.Checkout.Session): string | null {
  return session.metadata?.booking_id || session.client_reference_id || null;
}

async function loadBooking(bookingId: string): Promise<DbBooking | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw new Error(`booking lookup failed: ${error.message}`);
  return data as DbBooking | null;
}

async function confirmBooking(session: Stripe.Checkout.Session) {
  const bookingId = bookingIdFrom(session);
  if (!bookingId) {
    console.warn(`Checkout Session ${session.id} has no booking_id; ignoring.`);
    return;
  }

  const supabase = getSupabaseAdmin();
  let booking = await loadBooking(bookingId);
  if (!booking) {
    console.error(`Paid Checkout Session ${session.id} references unknown booking ${bookingId}.`);
    return;
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  if (booking.status === "cancelled") {
    // Payment arrived for a booking that was released (e.g. cancelled by the
    // team). Do not silently re-book the dates: flag it for manual handling.
    console.error(
      `ACTION NEEDED: booking ${bookingId} was paid (payment ${paymentIntentId}) but is cancelled. Refund or rebook manually.`
    );
    return;
  }

  if (booking.status === "pending") {
    const { data: updated, error } = await supabase
      .from("bookings")
      .update({
        status: "confirmed",
        paid_at: new Date().toISOString(),
        stripe_checkout_session_id: session.id,
        stripe_payment_intent_id: paymentIntentId,
      })
      .eq("id", bookingId)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`booking confirm failed: ${error.message}`);
    if (!updated) {
      // Either a concurrent delivery confirmed it, or RLS blocked the write.
      booking = await loadBooking(bookingId);
      if (booking?.status !== "confirmed") {
        throw new Error(
          `booking ${bookingId} could not be confirmed (check SUPABASE_SERVICE_ROLE_KEY)`
        );
      }
    } else {
      booking = updated as DbBooking;
    }
  }

  if (!booking || booking.status !== "confirmed" || booking.confirmation_sent_at) {
    return;
  }

  const emailData = await toEmailData(booking);
  await sendEmail(bookingConfirmedEmail(emailData));

  const staffEmail = process.env.STAFF_NOTIFICATION_EMAIL;
  if (staffEmail) {
    try {
      await sendEmail(staffPaidNotification(emailData, staffEmail));
    } catch (err) {
      // The customer is already notified; do not trigger a retry for this.
      console.error(`staff notification failed for booking ${bookingId}:`, err);
    }
  }

  const { error } = await supabase
    .from("bookings")
    .update({ confirmation_sent_at: new Date().toISOString() })
    .eq("id", bookingId);
  if (error) console.error(`saving confirmation_sent_at failed for ${bookingId}:`, error);
}

async function releaseBooking(
  session: Stripe.Checkout.Session,
  reason: string
) {
  const bookingId = bookingIdFrom(session);
  if (!bookingId) return;

  // Only a still-unpaid booking tied to this exact session is released.
  const { data, error } = await getSupabaseAdmin()
    .from("bookings")
    .update({ status: "cancelled" })
    .eq("id", bookingId)
    .eq("status", "pending")
    // null covers the rare case where saving the session id failed at creation.
    .or(`stripe_checkout_session_id.eq.${session.id},stripe_checkout_session_id.is.null`)
    .select("id");
  if (error) throw new Error(`booking release failed: ${error.message}`);
  if (data?.length) {
    console.log(`booking ${bookingId} released (${reason}).`);
  }
}

async function toEmailData(booking: DbBooking): Promise<BookingEmailData> {
  const { data: car } = await getSupabaseAdmin()
    .from("cars")
    .select("name")
    .eq("id", booking.car_id)
    .maybeSingle();

  return {
    bookingId: booking.id,
    fullName: booking.full_name,
    email: booking.email,
    carName: car?.name ?? booking.car_id,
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
