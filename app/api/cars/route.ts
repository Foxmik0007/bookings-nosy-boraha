import { NextResponse } from "next/server";
import { apiError } from "@/app/lib/api/errors";
import { listActiveCars, listUpcomingBookedRanges } from "@/app/lib/bookings/repository";
import { eachDateInRange } from "@/app/lib/dates";
import type { Car } from "@/app/lib/types";

/** GET /api/cars: active cars with the dates they are already booked. */
export async function GET() {
  try {
    const [cars, ranges] = await Promise.all([listActiveCars(), listUpcomingBookedRanges()]);

    const unavailableByCar = new Map<string, Set<string>>();
    for (const range of ranges) {
      const days = unavailableByCar.get(range.car_id) ?? new Set<string>();
      for (const day of eachDateInRange(range.start_date, range.end_date)) days.add(day);
      unavailableByCar.set(range.car_id, days);
    }

    return NextResponse.json(
      cars.map((car): Car => ({
        id: car.id,
        name: car.name,
        image: car.image_url ?? undefined,
        dailyRate: Number(car.daily_rate_eur),
        unavailableDates: [...(unavailableByCar.get(car.id) ?? [])].sort(),
      }))
    );
  } catch (err) {
    console.error("GET /api/cars failed:", err);
    return apiError("SERVER_ERROR");
  }
}
