import type { BookingErrorCode } from "@/app/lib/api/errors";
import { isPickupTime, isSupportedCurrency } from "@/app/lib/booking";
import type { Currency } from "@/app/lib/currency";
import { isBookingWindowValid } from "@/app/lib/dates";
import { isValidEmail } from "@/app/lib/email";
import type { BookingPayload } from "@/app/lib/types";

/** A booking request that passed validation, with normalized fields. */
export type BookingRequest = {
  locale: "en" | "fr";
  carId: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  currency: Currency;
  customer: {
    fullName: string;
    email: string;
    phone: string | null;
    hotel: string | null;
    additionalInfo: string | null;
  };
};

export type ParseResult =
  | { ok: true; booking: BookingRequest }
  | { ok: false; code: BookingErrorCode };

function clean(value: string | undefined, max: number): string | null {
  return value?.trim().slice(0, max) || null;
}

/** Validates and normalizes an untrusted booking request body (no I/O). */
export function parseBookingRequest(body: unknown): ParseResult {
  const data = (body ?? {}) as Partial<BookingPayload>;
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
    return { ok: false, code: "MISSING_FIELDS" };
  }
  if (!isValidEmail(customer.email)) return { ok: false, code: "INVALID_EMAIL" };
  if (!isBookingWindowValid(data.startDate, data.endDate)) return { ok: false, code: "INVALID_DATES" };
  if (!isPickupTime(data.pickupTime)) return { ok: false, code: "INVALID_PICKUP_TIME" };
  if (!isSupportedCurrency(data.currency)) return { ok: false, code: "INVALID_CURRENCY" };

  return {
    ok: true,
    booking: {
      locale: data.locale === "fr" ? "fr" : "en",
      carId: data.carId,
      startDate: data.startDate,
      endDate: data.endDate,
      pickupTime: data.pickupTime,
      currency: data.currency,
      customer: {
        fullName: customer.fullName.trim().slice(0, 120),
        email: customer.email.trim().toLowerCase().slice(0, 254),
        phone: clean(customer.phone, 40),
        hotel: clean(customer.hotel, 160),
        additionalInfo: clean(customer.additionalInfo, 1000),
      },
    },
  };
}
