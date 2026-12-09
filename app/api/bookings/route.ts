import { NextResponse } from "next/server";
import { appBaseUrl } from "@/app/lib/appUrl";
import { checkPaymentReadiness } from "@/app/lib/paymentReadiness";
import { isPickupTime, isSupportedCurrency } from "@/app/lib/booking";
import { paymentLinkEmail } from "@/app/lib/bookingEmails";
import type { Currency } from "@/app/lib/currency";
import { datesOverlap, isBookingWindowValid } from "@/app/lib/dates";
import { isValidEmail } from "@/app/lib/email";
import { sendEmail } from "@/app/lib/mailer";
import { priceBooking } from "@/app/lib/pricing";
import {
  CHECKOUT_INTEGRATION_ID,
  CHECKOUT_TTL_SECONDS,
  getStripe,
} from "@/app/lib/stripe";
import { getSupabaseAdmin } from "@/app/lib/supabase/admin";
import { ACTIVE_BOOKING_STATUSES } from "@/app/lib/supabase/types";
import type { BookingPayload } from "@/app/lib/types";

export type BookingErrorCode =
  | "INVALID_JSON"
  | "MISSING_FIELDS"
  | "INVALID_EMAIL"
  | "INVALID_DATES"
  | "INVALID_PICKUP_TIME"
  | "INVALID_CURRENCY"
  | "CAR_NOT_FOUND"
  | "DATE_CONFLICT"
  | "PAYMENT_SETUP_FAILED"
  | "PAYMENTS_UNAVAILABLE"
  | "EMAIL_FAILED"
  | "SERVER_ERROR";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { errorCode: "INVALID_JSON" satisfies BookingErrorCode },
      { status: 400 }
    );
  }

  const data = body as Partial<BookingPayload>;
  const customer = data.customer;

  if (
    !data.carId ||
    !data.startDate ||
    !data.endDate ||
    !data.pickupTime ||
    !data.currency ||
    !customer?.fullName?.trim() ||
    !customer?.email?.trim()
  ) {
    return NextResponse.json(
      { errorCode: "MISSING_FIELDS" satisfies BookingErrorCode },
      { status: 400 }
    );
  }

  if (!isValidEmail(customer.email)) {
    return NextResponse.json(
      { errorCode: "INVALID_EMAIL" satisfies BookingErrorCode },
      { status: 400 }
    );
  }

  if (!isBookingWindowValid(data.startDate, data.endDate)) {
    return NextResponse.json(
      { errorCode: "INVALID_DATES" satisfies BookingErrorCode },
      { status: 400 }
    );
  }

  if (!isPickupTime(data.pickupTime)) {
    return NextResponse.json(
      { errorCode: "INVALID_PICKUP_TIME" satisfies BookingErrorCode },
      { status: 400 }
    );
  }

  if (!isSupportedCurrency(data.currency)) {
    return NextResponse.json(
      { errorCode: "INVALID_CURRENCY" satisfies BookingErrorCode },
      { status: 400 }
    );
  }

  const locale = data.locale === "fr" ? "fr" : "en";
  const currency: Currency = data.currency;

  const booking: BookingPayload = {
    locale,
    carId: data.carId,
    startDate: data.startDate,
    endDate: data.endDate,
    pickupTime: data.pickupTime,
    currency: data.currency,
    customer: {
      fullName: customer.fullName.trim().slice(0, 120),
      email: customer.email.trim().toLowerCase().slice(0, 254),
      phone: customer.phone?.trim().slice(0, 40) || undefined,
      hotel: customer.hotel?.trim().slice(0, 160) || undefined,
      additionalInfo: customer.additionalInfo?.trim().slice(0, 1000) || undefined,
    },
  };

  // Fail closed: never save a booking or create a payment link unless the
  // whole flow (Stripe, webhook, email, DB) is correctly configured.
  const baseUrl = appBaseUrl(request);
  const readiness = await checkPaymentReadiness(baseUrl);
  if (!readiness.ready) {
    console.error(
      "Booking refused, online payments are NOT ready:\n- " + readiness.problems.join("\n- ")
    );
    return NextResponse.json(
      { errorCode: "PAYMENTS_UNAVAILABLE" satisfies BookingErrorCode },
      { status: 503 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();

    const { data: car, error: carError } = await supabase
      .from("cars")
      .select("id, name, daily_rate_eur")
      .eq("id", booking.carId)
      .eq("active", true)
      .maybeSingle();

    if (carError) {
      console.error("car lookup failed:", carError);
      return NextResponse.json(
        { errorCode: "SERVER_ERROR" satisfies BookingErrorCode },
        { status: 500 }
      );
    }

    if (!car) {
      return NextResponse.json(
        { errorCode: "CAR_NOT_FOUND" satisfies BookingErrorCode },
        { status: 404 }
      );
    }

    const { data: existing, error: existingError } = await supabase
      .from("bookings")
      .select("start_date, end_date")
      .eq("car_id", booking.carId)
      .in("status", [...ACTIVE_BOOKING_STATUSES]);

    if (existingError) {
      console.error("conflict query failed:", existingError);
      return NextResponse.json(
        { errorCode: "SERVER_ERROR" satisfies BookingErrorCode },
        { status: 500 }
      );
    }

    const hasConflict = (existing ?? []).some((row) =>
      datesOverlap(
        booking.startDate,
        booking.endDate,
        row.start_date,
        row.end_date
      )
    );

    if (hasConflict) {
      return NextResponse.json(
        { errorCode: "DATE_CONFLICT" satisfies BookingErrorCode },
        { status: 409 }
      );
    }

    // Price is always recomputed here; the client total is display-only.
    const price = priceBooking(
      Number(car.daily_rate_eur),
      booking.startDate,
      booking.endDate,
      currency
    );

    const { data: inserted, error: insertError } = await supabase
      .from("bookings")
      .insert({
        car_id: booking.carId,
        start_date: booking.startDate,
        end_date: booking.endDate,
        pickup_time: booking.pickupTime,
        currency,
        full_name: booking.customer.fullName,
        email: booking.customer.email,
        phone: booking.customer.phone ?? null,
        hotel: booking.customer.hotel ?? null,
        additional_info: booking.customer.additionalInfo ?? null,
        locale,
        amount_total: price.total,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("booking insert failed:", insertError);
      return NextResponse.json(
        { errorCode: "SERVER_ERROR" satisfies BookingErrorCode },
        { status: 500 }
      );
    }

    const bookingId: string = inserted.id;

    // Create the Stripe Checkout Session that the payment link points to.
    let checkoutUrl: string;
    let checkoutSessionId: string | null = null;
    try {
      const session = await getStripe().checkout.sessions.create(
        {
          mode: "payment",
          customer_email: booking.customer.email,
          client_reference_id: bookingId,
          locale,
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: currency.toLowerCase(),
                unit_amount: price.unitAmount,
                product_data: {
                  name: `${car.name} (${price.days} ${
                    locale === "fr"
                      ? price.days === 1 ? "jour" : "jours"
                      : price.days === 1 ? "day" : "days"
                  })`,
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
      checkoutSessionId = session.id;
      if (!session.url) throw new Error("Checkout Session has no URL");
      checkoutUrl = session.url;

      const { error: linkError } = await supabase
        .from("bookings")
        .update({ stripe_checkout_session_id: session.id })
        .eq("id", bookingId);
      if (linkError) {
        throw new Error(`saving checkout session id failed: ${linkError.message}`);
      }
    } catch (err) {
      console.error("Stripe checkout setup failed:", err);
      // Kill the session if it exists and release the dates.
      await abandonBooking(bookingId, checkoutSessionId);
      return NextResponse.json(
        { errorCode: "PAYMENT_SETUP_FAILED" satisfies BookingErrorCode },
        { status: 502 }
      );
    }

    // Email the payment link. The link is only handed out once the email has
    // gone through; otherwise the link is killed and the booking released.
    try {
      await sendEmail(
        paymentLinkEmail(
          {
            bookingId,
            fullName: booking.customer.fullName,
            email: booking.customer.email,
            carName: car.name,
            startDate: booking.startDate,
            endDate: booking.endDate,
            pickupTime: booking.pickupTime,
            days: price.days,
            total: price.total,
            currency,
            locale,
          },
          checkoutUrl
        )
      );
    } catch (err) {
      console.error(`payment link email failed for booking ${bookingId}:`, err);
      await abandonBooking(bookingId, checkoutSessionId);
      return NextResponse.json(
        { errorCode: "EMAIL_FAILED" satisfies BookingErrorCode },
        { status: 502 }
      );
    }

    const { error: sentError } = await supabase
      .from("bookings")
      .update({ payment_link_sent_at: new Date().toISOString() })
      .eq("id", bookingId);
    if (sentError) {
      // The email is out, so the customer can pay; just log the bookkeeping miss.
      console.error(`saving payment_link_sent_at failed for ${bookingId}:`, sentError);
    }

    return NextResponse.json({
      ok: true,
      bookingId,
      checkoutUrl,
      emailSent: true,
    });
  } catch (err) {
    console.error("POST /api/bookings failed:", err);
    return NextResponse.json(
      { errorCode: "SERVER_ERROR" satisfies BookingErrorCode },
      { status: 500 }
    );
  }
}

/**
 * Makes sure nobody can pay for a booking we could not complete: expires the
 * Stripe Checkout Session first, then releases the dates.
 */
async function abandonBooking(bookingId: string, checkoutSessionId: string | null) {
  if (checkoutSessionId) {
    try {
      await getStripe().checkout.sessions.expire(checkoutSessionId);
    } catch (err) {
      // The URL was never shown or emailed, so it cannot be reached anyway.
      console.error(`expiring checkout session ${checkoutSessionId} failed:`, err);
    }
  }
  const { error } = await getSupabaseAdmin()
    .from("bookings")
    .update({ status: "cancelled" })
    .eq("id", bookingId)
    .eq("status", "pending");
  if (error) console.error(`cancelling booking ${bookingId} failed:`, error);
}
