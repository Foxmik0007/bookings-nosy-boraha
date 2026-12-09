import type { BookingPayload, BookingResponse, Car } from "@/app/lib/types";

/**
 * The ONLY way this app talks to the backend: HTTPS calls to api-nosy-boraha.
 * No database, Stripe or email access happens in this app (enforced by lint
 * and tests/unit/noBackendAccess.test.ts).
 */
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

/** A failed API call. `errorCode` comes from the API, or NETWORK_ERROR if it was unreachable. */
export class ApiError extends Error {
  constructor(
    readonly errorCode: string,
    readonly status: number
  ) {
    super(`API error ${status}: ${errorCode}`);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { Accept: "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError("NETWORK_ERROR", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError((data as { errorCode?: string } | null)?.errorCode ?? "SERVER_ERROR", res.status);
  }
  return data as T;
}

export const api = {
  listCars: () => request<Car[]>("/v1/cars"),
  paymentStatus: () => request<{ ready: boolean }>("/v1/payments/status"),
  createBooking: (payload: BookingPayload) =>
    request<BookingResponse>("/v1/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
