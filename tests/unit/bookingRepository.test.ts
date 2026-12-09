import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARS, createFakeDb, type FakeDb } from "@/tests/helpers/fakeSupabase";

const h = vi.hoisted(() => ({ db: null as unknown as FakeDb }));
vi.mock("@/app/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db.client }));

import * as repo from "@/app/lib/bookings/repository";

const B = (o: Record<string, unknown>) => ({ car_id: "rav4", status: "confirmed", start_date: "2027-01-10", end_date: "2027-01-12", ...o });

beforeEach(() => {
  h.db = createFakeDb({ cars: CARS.map((c) => ({ ...c })), bookings: [] });
});

describe("hasOverlappingBooking", () => {
  beforeEach(() => {
    h.db.tables.bookings = [B({ id: "a" })];
  });
  it.each([
    ["2027-01-08", "2027-01-10", true],  // touches first day
    ["2027-01-12", "2027-01-14", true],  // touches last day
    ["2027-01-11", "2027-01-11", true],  // inside
    ["2027-01-01", "2027-01-31", true],  // around
    ["2027-01-13", "2027-01-15", false], // after
    ["2027-01-05", "2027-01-09", false], // before
  ])("%s → %s overlaps: %s", async (start, end, expected) => {
    expect(await repo.hasOverlappingBooking("rav4", start, end)).toBe(expected);
  });
  it("ignores cancelled bookings and other cars", async () => {
    h.db.tables.bookings = [B({ id: "a", status: "cancelled" }), B({ id: "b", car_id: "civic" })];
    expect(await repo.hasOverlappingBooking("rav4", "2027-01-10", "2027-01-12")).toBe(false);
  });
  it("is a single query", async () => {
    await repo.hasOverlappingBooking("rav4", "2027-01-10", "2027-01-12");
    expect(h.db.queries).toEqual(["bookings:select"]);
  });
});

describe("findActiveCar", () => {
  it("returns the rate as a number and hides inactive cars", async () => {
    expect(await repo.findActiveCar("rav4")).toEqual({ id: "rav4", name: "Toyota RAV4", dailyRateEur: 65 });
    expect(await repo.findActiveCar("old")).toBeNull();
  });
  it("throws on database errors", async () => {
    h.db.failNext("cars");
    await expect(repo.findActiveCar("rav4")).rejects.toThrow(/car lookup failed/);
  });
});

describe("confirmPendingBooking", () => {
  it("confirms and returns the row with the car name in one round trip", async () => {
    h.db.tables.bookings = [B({ id: "x", status: "pending" })];
    const row = await repo.confirmPendingBooking("x", { checkoutSessionId: "cs_1", paymentIntentId: "pi_1" });
    expect(row).toMatchObject({ id: "x", status: "confirmed", car_name: "Toyota RAV4", stripe_payment_intent_id: "pi_1" });
    expect(row).not.toHaveProperty("cars");
    expect(h.db.queries).toEqual(["bookings:update"]);
  });
  it("returns null and changes nothing when the booking is not pending", async () => {
    h.db.tables.bookings = [B({ id: "x", status: "cancelled" })];
    expect(await repo.confirmPendingBooking("x", { checkoutSessionId: "cs_1", paymentIntentId: null })).toBeNull();
    expect(h.db.tables.bookings[0].status).toBe("cancelled");
  });
});

describe("cancelPendingBooking", () => {
  it("only releases a pending booking tied to the given session (or with none saved)", async () => {
    h.db.tables.bookings = [
      B({ id: "mine", status: "pending", stripe_checkout_session_id: "cs_1" }),
      B({ id: "newer", status: "pending", stripe_checkout_session_id: "cs_2" }),
      B({ id: "unsaved", status: "pending", stripe_checkout_session_id: null }),
      B({ id: "paid", status: "confirmed", stripe_checkout_session_id: "cs_1" }),
    ];
    expect(await repo.cancelPendingBooking("mine", "cs_1")).toBe(true);
    expect(await repo.cancelPendingBooking("newer", "cs_1")).toBe(false);
    expect(await repo.cancelPendingBooking("unsaved", "cs_1")).toBe(true);
    expect(await repo.cancelPendingBooking("paid", "cs_1")).toBe(false);
    expect(h.db.tables.bookings.map((b) => b.status)).toEqual(["cancelled", "pending", "cancelled", "confirmed"]);
  });
});

describe("listUpcomingBookedRanges", () => {
  it("skips bookings that already ended and inactive statuses", async () => {
    h.db.tables.bookings = [
      B({ id: "past", start_date: "2027-01-01", end_date: "2027-01-04" }),
      B({ id: "ending-today", start_date: "2027-01-03", end_date: "2027-01-05" }),
      B({ id: "future", start_date: "2027-02-01", end_date: "2027-02-02", status: "pending" }),
      B({ id: "cancelled", start_date: "2027-02-01", end_date: "2027-02-02", status: "cancelled" }),
    ];
    const ranges = await repo.listUpcomingBookedRanges(new Date(2027, 0, 5));
    expect(ranges.map((r) => r.end_date)).toEqual(["2027-01-05", "2027-02-02"]);
  });
});
