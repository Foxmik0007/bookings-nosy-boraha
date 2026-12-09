const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = parseIsoDate(value);
  return toIsoDate(parsed) === value;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Inclusive list of YYYY-MM-DD between start and end. */
export function eachDateInRange(start: string, end: string): string[] {
  const result: string[] = [];
  const cur = parseIsoDate(start);
  const last = parseIsoDate(end);
  while (cur <= last) {
    result.push(toIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return result;
}

export function maxBookingDate(from = new Date()): Date {
  const max = startOfDay(from);
  max.setFullYear(max.getFullYear() + 1);
  return max;
}

export function isBookingWindowValid(
  startDate: string,
  endDate: string,
  now = new Date()
): boolean {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) return false;
  if (endDate < startDate) return false;

  const today = startOfDay(now);
  const max = maxBookingDate(now);
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (start < today) return false;
  if (end > max) return false;
  return true;
}

/** True when [aStart, aEnd] overlaps [bStart, bEnd] (inclusive dates). */
export function datesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

/** Inclusive day count between YYYY-MM-DD start and end (timezone-safe). */
export function rentalDays(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const ms = Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd);
  return Math.round(ms / 86_400_000) + 1;
}
