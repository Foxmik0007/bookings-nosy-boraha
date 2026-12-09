import { toIsoDate } from "@/app/lib/dates";

/** YYYY-MM-DD `n` days from today (local time, like the API's checks). */
export function daysFromNow(n: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return toIsoDate(d);
}
