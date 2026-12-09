export type Currency = "EUR" | "CAD" | "USD" | "GBP";

/** Rates relative to EUR (API dailyRate is treated as euros). */
const EUR_TO: Record<Currency, number> = {
  EUR: 1,
  CAD: 1.5,
  USD: 1.08,
  GBP: 0.86,
};

export const CURRENCY_CODES: Currency[] = ["EUR", "CAD", "USD", "GBP"];

export function convertFromEur(amountEur: number, currency: Currency): number {
  return amountEur * EUR_TO[currency];
}

export function formatMoney(
  amountEur: number,
  currency: Currency,
  localeTag = "en-US"
): string {
  return formatAmount(convertFromEur(amountEur, currency), currency, localeTag);
}

/** Format an amount that is already in `currency` (no conversion). */
export function formatAmount(
  amount: number,
  currency: Currency,
  localeTag = "en-US"
): string {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = rounded.toLocaleString(localeTag, {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  });

  switch (currency) {
    case "EUR":
      return `€${formatted}`;
    case "GBP":
      return `£${formatted}`;
    case "CAD":
      return `CA$${formatted}`;
    case "USD":
      return `US$${formatted}`;
  }
}
