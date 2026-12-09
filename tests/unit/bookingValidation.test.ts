import { describe, expect, it } from "vitest";
import { parseBookingRequest } from "@/app/lib/bookings/validation";
import { daysFromNow } from "@/tests/helpers/dates";

const valid = () => ({
  carId: "rav4",
  startDate: daysFromNow(5),
  endDate: daysFromNow(6),
  pickupTime: "09:00",
  currency: "USD",
  customer: { fullName: "  Jane Doe  ", email: "  Jane@Example.COM " },
});

describe("parseBookingRequest", () => {
  it("normalizes a valid request", () => {
    const r = parseBookingRequest({ ...valid(), customer: { ...valid().customer, phone: "  ", hotel: " Chez Maggie " } });
    expect(r).toEqual({
      ok: true,
      booking: {
        locale: "en",
        carId: "rav4",
        startDate: valid().startDate,
        endDate: valid().endDate,
        pickupTime: "09:00",
        currency: "USD",
        customer: { fullName: "Jane Doe", email: "jane@example.com", phone: null, hotel: "Chez Maggie", additionalInfo: null },
      },
    });
  });

  it("keeps fr and defaults any other locale to en", () => {
    expect(parseBookingRequest({ ...valid(), locale: "fr" })).toMatchObject({ booking: { locale: "fr" } });
    expect(parseBookingRequest({ ...valid(), locale: "de" })).toMatchObject({ booking: { locale: "en" } });
  });

  it("truncates long free-text fields", () => {
    const r = parseBookingRequest({ ...valid(), customer: { ...valid().customer, additionalInfo: "x".repeat(5000), fullName: "y".repeat(500) } });
    if (!r.ok) throw new Error("expected ok");
    expect(r.booking.customer.additionalInfo).toHaveLength(1000);
    expect(r.booking.customer.fullName).toHaveLength(120);
  });

  it.each([
    ["null body", null, "MISSING_FIELDS"],
    ["array body", [], "MISSING_FIELDS"],
    ["blank name", { ...valid(), customer: { fullName: "   ", email: "a@b.co" } }, "MISSING_FIELDS"],
    ["bad email", { ...valid(), customer: { fullName: "A", email: "a@b" } }, "INVALID_EMAIL"],
    ["reversed dates", { ...valid(), startDate: daysFromNow(6), endDate: daysFromNow(5) }, "INVALID_DATES"],
    ["bad pickup time", { ...valid(), pickupTime: "9:00" }, "INVALID_PICKUP_TIME"],
    ["unsupported currency", { ...valid(), currency: "MGA" }, "INVALID_CURRENCY"],
  ])("rejects %s", (_n, body, code) => {
    expect(parseBookingRequest(body)).toEqual({ ok: false, code });
  });
});
