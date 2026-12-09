import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARS, createFakeDb, type FakeDb } from "@/tests/helpers/fakeSupabase";
import { daysFromNow } from "@/tests/helpers/dates";

const h = vi.hoisted(() => ({ db: null as unknown as FakeDb }));
vi.mock("@/app/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db.client }));

import { GET } from "@/app/api/cars/route";

beforeEach(() => {
  h.db = createFakeDb({ cars: CARS.map((c) => ({ ...c })), bookings: [] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/cars", () => {
  it("lists active cars with their upcoming unavailable dates, in 2 queries", async () => {
    h.db.tables.bookings = [
      { car_id: "rav4", status: "confirmed", start_date: daysFromNow(3), end_date: daysFromNow(4) },
      { car_id: "rav4", status: "pending", start_date: daysFromNow(4), end_date: daysFromNow(5) },
      { car_id: "rav4", status: "cancelled", start_date: daysFromNow(10), end_date: daysFromNow(10) },
      { car_id: "civic", status: "confirmed", start_date: daysFromNow(-9), end_date: daysFromNow(-8) },
    ];
    const cars = await (await GET()).json();
    expect(cars.map((c: { id: string }) => c.id).sort()).toEqual(["civic", "rav4"]);
    const rav4 = cars.find((c: { id: string }) => c.id === "rav4");
    expect(rav4).toMatchObject({ name: "Toyota RAV4", dailyRate: 65 });
    expect(rav4.unavailableDates).toEqual([daysFromNow(3), daysFromNow(4), daysFromNow(5)]);
    expect(cars.find((c: { id: string }) => c.id === "civic").unavailableDates).toEqual([]);
    expect(h.db.queries.sort()).toEqual(["bookings:select", "cars:select"]);
  });

  it("returns SERVER_ERROR when the database fails", async () => {
    h.db.failNext("bookings");
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ errorCode: "SERVER_ERROR" });
  });
});
