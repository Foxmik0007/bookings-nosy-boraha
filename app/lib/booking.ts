import type { Currency } from "@/app/lib/currency";

export const PICKUP_TIMES = [
  "06:00",
  "07:00",
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
] as const;

export type PickupTime = (typeof PICKUP_TIMES)[number];

export function isPickupTime(value: string): value is PickupTime {
  return (PICKUP_TIMES as readonly string[]).includes(value);
}

export function isSupportedCurrency(value: string): value is Currency {
  return value === "EUR" || value === "CAD" || value === "USD" || value === "GBP";
}
