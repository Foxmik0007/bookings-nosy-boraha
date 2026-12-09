import { beforeEach, describe, expect, it, vi } from "vitest";
import { READY_ENV, endpoint } from "@/tests/helpers/readyEnv";

const h = vi.hoisted(() => ({ listEndpoints: vi.fn() }));
vi.mock("@/app/lib/stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/stripe")>()),
  getStripe: () => ({ webhookEndpoints: { list: h.listEndpoints } }),
}));

import { GET } from "@/app/api/payments/status/route";
import { resetPaymentReadinessCache } from "@/app/lib/paymentReadiness";

const get = () => GET(new Request("https://bookings.example.com/api/payments/status"));

beforeEach(() => {
  for (const [k, v] of Object.entries(READY_ENV)) vi.stubEnv(k, v);
  resetPaymentReadinessCache();
  h.listEndpoints.mockReset().mockResolvedValue({ data: [endpoint("https://bookings.example.com/api/stripe/webhook")] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/payments/status", () => {
  it("reports ready, uncached", async () => {
    const res = await get();
    expect(await res.json()).toEqual({ ready: true });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("reports not ready without leaking configuration details", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "pk_test_secretish");
    const res = await get();
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ready: false });
    expect(text).not.toMatch(/STRIPE|pk_test/);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("STRIPE_WEBHOOK_SECRET"));
  });
});
