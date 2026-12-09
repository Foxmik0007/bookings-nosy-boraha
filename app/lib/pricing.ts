import { convertFromEur, type Currency } from "@/app/lib/currency";
import { rentalDays } from "@/app/lib/dates";

export type BookingPrice = {
  days: number;
  /** Total in the charge currency, e.g. 135.5 */
  total: number;
  /** Total in the currency's smallest unit (cents), as Stripe expects. */
  unitAmount: number;
};

/**
 * Server-side price for a booking. Uses the same fixed EUR rates the UI shows,
 * so the customer pays exactly the estimated total they saw.
 */
export function priceBooking(
  dailyRateEur: number,
  startDate: string,
  endDate: string,
  currency: Currency
): BookingPrice {
  const days = rentalDays(startDate, endDate);
  const unitAmount = Math.round(
    convertFromEur(dailyRateEur * days, currency) * 100
  );
  return { days, total: unitAmount / 100, unitAmount };
}
