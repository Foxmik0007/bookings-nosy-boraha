import { describe, expect, it } from "vitest";
import { CURRENCY_CODES, convertFromEur, formatAmount, formatMoney } from "@/app/lib/currency";
import { rentalDays } from "@/app/lib/dates";
import { priceBooking } from "@/app/lib/pricing";

describe("priceBooking", () => {
  it("charges days × daily rate in EUR cents", () => {
    expect(priceBooking(45, "2027-01-10", "2027-01-12", "EUR")).toEqual({
      days: 3, total: 135, unitAmount: 13500,
    });
  });

  it("converts with the same fixed rates the UI shows", () => {
    expect(priceBooking(65, "2027-01-10", "2027-01-11", "USD").unitAmount).toBe(14040); // 130 × 1.08
    expect(priceBooking(65, "2027-01-10", "2027-01-11", "CAD").unitAmount).toBe(19500); // 130 × 1.5
    expect(priceBooking(65, "2027-01-10", "2027-01-11", "GBP").unitAmount).toBe(11180); // 130 × 0.86
  });

  it("always returns whole cents that match the estimate shown in the UI", () => {
    const ranges = [["2027-01-10", "2027-01-10"], ["2027-03-27", "2027-04-02"], ["2026-12-30", "2027-01-03"]];
    for (const rate of [45, 65, 80, 95, 33.33, 19.99]) {
      for (const currency of CURRENCY_CODES) {
        for (const [start, end] of ranges) {
          const price = priceBooking(rate, start, end, currency);
          expect(Number.isInteger(price.unitAmount)).toBe(true);
          const shownInUi = formatMoney(rate * rentalDays(start, end), currency);
          expect(formatAmount(price.total, currency)).toBe(shownInUi);
        }
      }
    }
  });
});

describe("currency formatting", () => {
  it("formats each currency with its symbol", () => {
    expect(formatAmount(135, "EUR")).toBe("€135");
    expect(formatAmount(140.4, "USD")).toBe("US$140.40");
    expect(formatAmount(1950, "CAD")).toBe("CA$1,950");
    expect(formatAmount(111.8, "GBP", "fr-FR")).toBe("£111,80");
  });
  it("formatMoney converts from EUR first", () => {
    expect(formatMoney(100, "CAD")).toBe(formatAmount(convertFromEur(100, "CAD"), "CAD"));
  });
});
