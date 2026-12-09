import { NextResponse } from "next/server";

/** Error codes returned to the booking UI (mapped to i18n messages there). */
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

const HTTP_STATUS: Record<BookingErrorCode, number> = {
  INVALID_JSON: 400,
  MISSING_FIELDS: 400,
  INVALID_EMAIL: 400,
  INVALID_DATES: 400,
  INVALID_PICKUP_TIME: 400,
  INVALID_CURRENCY: 400,
  CAR_NOT_FOUND: 404,
  DATE_CONFLICT: 409,
  PAYMENT_SETUP_FAILED: 502,
  EMAIL_FAILED: 502,
  PAYMENTS_UNAVAILABLE: 503,
  SERVER_ERROR: 500,
};

/** An expected failure that maps directly to an API error response. */
export class BookingError extends Error {
  constructor(
    readonly code: BookingErrorCode,
    message: string = code
  ) {
    super(message);
    this.name = "BookingError";
  }
}

export function apiError(code: BookingErrorCode) {
  return NextResponse.json({ errorCode: code }, { status: HTTP_STATUS[code] });
}

/** Turns anything thrown by a service into an API response (unknown → 500). */
export function errorResponse(err: unknown, context: string) {
  if (err instanceof BookingError) return apiError(err.code);
  console.error(`${context} failed:`, err);
  return apiError("SERVER_ERROR");
}

/** Reads a JSON body without throwing. */
export async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false };
  }
}
