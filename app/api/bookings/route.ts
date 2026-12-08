import { NextResponse } from "next/server";
import { isPickupTime, isSupportedCurrency } from "@/app/lib/booking";
import { datesOverlap, isBookingWindowValid } from "@/app/lib/dates";
import { isValidEmail } from "@/app/lib/email";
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

  const booking: BookingPayload = {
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

  try {
    const supabase = getSupabaseAdmin();

    const { data: car, error: carError } = await supabase
      .from("cars")
      .select("id")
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

    const { data: inserted, error: insertError } = await supabase
      .from("bookings")
      .insert({
        car_id: booking.carId,
        start_date: booking.startDate,
        end_date: booking.endDate,
        pickup_time: booking.pickupTime,
        currency: booking.currency,
        full_name: booking.customer.fullName,
        email: booking.customer.email,
        phone: booking.customer.phone ?? null,
        hotel: booking.customer.hotel ?? null,
        additional_info: booking.customer.additionalInfo ?? null,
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

    return NextResponse.json({
      ok: true,
      bookingId: inserted.id,
    });
  } catch (err) {
    console.error("POST /api/bookings failed:", err);
    return NextResponse.json(
      { errorCode: "SERVER_ERROR" satisfies BookingErrorCode },
      { status: 500 }
    );
  }
}
