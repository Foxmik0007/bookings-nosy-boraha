import { NextResponse } from "next/server";
import { apiError, errorResponse, readJson } from "@/app/lib/api/errors";
import { appBaseUrl } from "@/app/lib/appUrl";
import { createBooking } from "@/app/lib/bookings/createBooking";
import { parseBookingRequest } from "@/app/lib/bookings/validation";
import type { BookingResponse } from "@/app/lib/types";

export type { BookingErrorCode } from "@/app/lib/api/errors";

/** POST /api/bookings: validate → book + email the Stripe payment link (see createBooking). */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) return apiError("INVALID_JSON");

  const parsed = parseBookingRequest(body.value);
  if (!parsed.ok) return apiError(parsed.code);

  try {
    const created = await createBooking(parsed.booking, appBaseUrl(request));
    return NextResponse.json({ ok: true, emailSent: true, ...created } satisfies BookingResponse);
  } catch (err) {
    return errorResponse(err, "POST /api/bookings");
  }
}
