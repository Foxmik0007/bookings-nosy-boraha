import type { BookingRequest } from "@/app/lib/bookings/validation";
import { toIsoDate } from "@/app/lib/dates";
import { getSupabaseAdmin } from "@/app/lib/supabase/admin";
import { ACTIVE_BOOKING_STATUSES, type DbBooking, type DbCar } from "@/app/lib/supabase/types";

/**
 * All Supabase access for cars and bookings. Each function is one round trip
 * and throws on database errors, so callers only deal with domain results.
 */

export type CarSummary = Pick<DbCar, "id" | "name"> & { dailyRateEur: number };

/** A booking row with its car's name joined in (no extra query). */
export type BookingWithCar = DbBooking & { car_name: string };

/** PostgREST embed of the related car through bookings.car_id. */
const BOOKING_WITH_CAR = "*, cars(name)";

const db = () => getSupabaseAdmin();

function fail(action: string, error: { message: string }): never {
  throw new Error(`${action} failed: ${error.message}`);
}

function withCarName(row: DbBooking & { cars?: { name: string } | null }): BookingWithCar {
  const { cars, ...booking } = row;
  return { ...booking, car_name: cars?.name ?? booking.car_id };
}

// ---- cars ---------------------------------------------------------------

export async function findActiveCar(carId: string): Promise<CarSummary | null> {
  const { data, error } = await db()
    .from("cars")
    .select("id, name, daily_rate_eur")
    .eq("id", carId)
    .eq("active", true)
    .maybeSingle();
  if (error) fail("car lookup", error);
  return data ? { id: data.id, name: data.name, dailyRateEur: Number(data.daily_rate_eur) } : null;
}

export async function listActiveCars(): Promise<DbCar[]> {
  const { data, error } = await db()
    .from("cars")
    .select("id, name, daily_rate_eur, image_url, active")
    .eq("active", true)
    .order("name", { ascending: true });
  if (error) fail("cars query", error);
  return (data ?? []) as DbCar[];
}

// ---- availability -------------------------------------------------------

/** True if an active booking for the car overlaps [startDate, endDate]. Fetches at most one row. */
export async function hasOverlappingBooking(carId: string, startDate: string, endDate: string): Promise<boolean> {
  const { data, error } = await db()
    .from("bookings")
    .select("id")
    .eq("car_id", carId)
    .in("status", [...ACTIVE_BOOKING_STATUSES])
    .lte("start_date", endDate)
    .gte("end_date", startDate)
    .limit(1);
  if (error) fail("conflict query", error);
  return (data ?? []).length > 0;
}

/** Active bookings that have not ended yet (all the calendar needs). */
export async function listUpcomingBookedRanges(today = new Date()) {
  const { data, error } = await db()
    .from("bookings")
    .select("car_id, start_date, end_date")
    .in("status", [...ACTIVE_BOOKING_STATUSES])
    .gte("end_date", toIsoDate(today));
  if (error) fail("bookings query", error);
  return (data ?? []) as Pick<DbBooking, "car_id" | "start_date" | "end_date">[];
}

// ---- booking lifecycle --------------------------------------------------

export async function insertPendingBooking(booking: BookingRequest, amountTotal: number): Promise<string> {
  const { data, error } = await db()
    .from("bookings")
    .insert({
      car_id: booking.carId,
      start_date: booking.startDate,
      end_date: booking.endDate,
      pickup_time: booking.pickupTime,
      currency: booking.currency,
      full_name: booking.customer.fullName,
      email: booking.customer.email,
      phone: booking.customer.phone,
      hotel: booking.customer.hotel,
      additional_info: booking.customer.additionalInfo,
      locale: booking.locale,
      amount_total: amountTotal,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) fail("booking insert", error);
  return data.id as string;
}

/** Records the emailed payment link (session id + sent time) in one write. */
export async function markPaymentLinkSent(bookingId: string, checkoutSessionId: string) {
  const { error } = await db()
    .from("bookings")
    .update({ stripe_checkout_session_id: checkoutSessionId, payment_link_sent_at: new Date().toISOString() })
    .eq("id", bookingId);
  if (error) fail("saving payment link", error);
}

/** Cancels a booking only while it is still pending. Returns true if it changed. */
export async function cancelPendingBooking(bookingId: string, checkoutSessionId?: string): Promise<boolean> {
  let query = db().from("bookings").update({ status: "cancelled" }).eq("id", bookingId).eq("status", "pending");
  if (checkoutSessionId) {
    // Only the session this booking belongs to may release it (null: id never saved).
    query = query.or(`stripe_checkout_session_id.eq.${checkoutSessionId},stripe_checkout_session_id.is.null`);
  }
  const { data, error } = await query.select("id");
  if (error) fail("booking cancel", error);
  return (data ?? []).length > 0;
}

/**
 * pending → confirmed in a single conditional write that also returns the
 * row with its car name. Returns null if the booking was not pending.
 */
export async function confirmPendingBooking(
  bookingId: string,
  payment: { checkoutSessionId: string; paymentIntentId: string | null }
): Promise<BookingWithCar | null> {
  const { data, error } = await db()
    .from("bookings")
    .update({
      status: "confirmed",
      paid_at: new Date().toISOString(),
      stripe_checkout_session_id: payment.checkoutSessionId,
      stripe_payment_intent_id: payment.paymentIntentId,
    })
    .eq("id", bookingId)
    .eq("status", "pending")
    .select(BOOKING_WITH_CAR)
    .maybeSingle();
  if (error) fail("booking confirm", error);
  return data ? withCarName(data) : null;
}

export async function findBookingWithCar(bookingId: string): Promise<BookingWithCar | null> {
  const { data, error } = await db().from("bookings").select(BOOKING_WITH_CAR).eq("id", bookingId).maybeSingle();
  if (error) fail("booking lookup", error);
  return data ? withCarName(data) : null;
}

export async function markConfirmationSent(bookingId: string) {
  const { error } = await db()
    .from("bookings")
    .update({ confirmation_sent_at: new Date().toISOString() })
    .eq("id", bookingId);
  if (error) fail("saving confirmation_sent_at", error);
}
