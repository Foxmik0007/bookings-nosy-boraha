import { NextResponse } from "next/server";
import { eachDateInRange } from "@/app/lib/dates";
import { getSupabaseAdmin } from "@/app/lib/supabase/admin";
import {
  ACTIVE_BOOKING_STATUSES,
  type DbBooking,
  type DbCar,
} from "@/app/lib/supabase/types";
import type { Car } from "@/app/lib/types";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();

    const { data: cars, error: carsError } = await supabase
      .from("cars")
      .select("id, name, daily_rate_eur, image_url, active")
      .eq("active", true)
      .order("name", { ascending: true });

    if (carsError) {
      console.error("cars query failed:", carsError);
      return NextResponse.json(
        { errorCode: "SERVER_ERROR" },
        { status: 500 }
      );
    }

    const { data: bookings, error: bookingsError } = await supabase
      .from("bookings")
      .select("car_id, start_date, end_date, status")
      .in("status", [...ACTIVE_BOOKING_STATUSES]);

    if (bookingsError) {
      console.error("bookings query failed:", bookingsError);
      return NextResponse.json(
        { errorCode: "SERVER_ERROR" },
        { status: 500 }
      );
    }

    const unavailableByCar = new Map<string, Set<string>>();
    for (const booking of (bookings ?? []) as Pick<
      DbBooking,
      "car_id" | "start_date" | "end_date"
    >[]) {
      const set =
        unavailableByCar.get(booking.car_id) ?? new Set<string>();
      for (const day of eachDateInRange(
        booking.start_date,
        booking.end_date
      )) {
        set.add(day);
      }
      unavailableByCar.set(booking.car_id, set);
    }

    const payload: Car[] = ((cars ?? []) as DbCar[]).map((car) => ({
      id: car.id,
      name: car.name,
      image: car.image_url ?? undefined,
      dailyRate: Number(car.daily_rate_eur),
      unavailableDates: [
        ...(unavailableByCar.get(car.id) ?? new Set<string>()),
      ].sort(),
    }));
    console.log("payload", payload);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/cars failed:", err);
    return NextResponse.json({ errorCode: "SERVER_ERROR" }, { status: 500 });
  }
}
