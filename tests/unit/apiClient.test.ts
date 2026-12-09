import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "@/app/lib/apiClient";

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("apiClient", () => {
  it("calls api-nosy-boraha's versioned endpoints", async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: "rav4" }])).mockResolvedValueOnce(json({ ready: true }));
    expect(await api.listCars()).toEqual([{ id: "rav4" }]);
    expect(await api.paymentStatus()).toEqual({ ready: true });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["http://localhost:4000/v1/cars", "http://localhost:4000/v1/payments/status"]);
  });

  it("posts bookings as JSON", async () => {
    fetchMock.mockResolvedValue(json({ ok: true, bookingId: "b1", checkoutUrl: "https://checkout.stripe.com/x", emailSent: true }, 201));
    const payload = { carId: "rav4", startDate: "2027-01-10", endDate: "2027-01-11", pickupTime: "09:00", currency: "EUR", customer: { fullName: "J", email: "j@x.co" } };
    expect(await api.createBooking(payload)).toMatchObject({ bookingId: "b1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:4000/v1/bookings");
    expect(init).toMatchObject({ method: "POST", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(init.body)).toEqual(payload);
  });

  it("throws ApiError with the API's error code", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: "DATE_CONFLICT" }, 409));
    await expect(api.listCars()).rejects.toMatchObject({ errorCode: "DATE_CONFLICT", status: 409 });
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(api.listCars()).rejects.toMatchObject({ errorCode: "SERVER_ERROR", status: 502 });
  });

  it("throws NETWORK_ERROR when the API is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const err = await api.paymentStatus().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.errorCode).toBe("NETWORK_ERROR");
  });
});
