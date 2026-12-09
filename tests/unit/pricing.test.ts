import { describe, expect, it } from "vitest";
import { CURRENCY_CODES, convertFromEur, formatAmount, formatMoney } from "@/app/lib/currency";
import { rentalDays } from "@/app/lib/dates";

// The charged amount is computed by api-nosy-boraha; these cover the estimate the UI shows.
describe("estimated total shown in the UI", () => {
  it("is days × daily rate, converted with the fixed display rates", () => {
    expect(formatMoney(65 * rentalDays("2027-01-10", "2027-01-12"), "EUR")).toBe("€195");
    expect(formatMoney(65 * 2, "USD")).toBe("US$140.40");
    expect(formatMoney(65 * 2, "CAD")).toBe("CA$195");
    expect(formatMoney(65 * 2, "GBP")).toBe("£111.80");
  });

  it("formatMoney converts from EUR first", () => {
    for (const c of CURRENCY_CODES) expect(formatMoney(100, c)).toBe(formatAmount(convertFromEur(100, c), c));
  });

  it("formats each currency with its symbol and locale", () => {
    expect(formatAmount(1950, "CAD")).toBe("CA$1,950");
    expect(formatAmount(111.8, "GBP", "fr-FR")).toBe("£111,80");
  });
});
