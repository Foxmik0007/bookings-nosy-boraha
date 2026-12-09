import { beforeEach, describe, expect, it, vi } from "vitest";
import { READY_ENV, endpoint } from "@/tests/helpers/readyEnv";

const h = vi.hoisted(() => ({ listEndpoints: vi.fn() }));
vi.mock("@/app/lib/stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/stripe")>()),
  getStripe: () => ({ webhookEndpoints: { list: h.listEndpoints } }),
}));

import { checkPaymentReadiness, configProblems, resetPaymentReadinessCache } from "@/app/lib/paymentReadiness";

const APP = "https://bookings.example.com";
const URL_ = `${APP}/api/stripe/webhook`;

beforeEach(() => {
  for (const [k, v] of Object.entries(READY_ENV)) vi.stubEnv(k, v);
  resetPaymentReadinessCache();
  h.listEndpoints.mockReset().mockResolvedValue({ data: [endpoint(URL_)] });
});

describe("configProblems", () => {
  it("is empty for a complete configuration", () => {
    expect(configProblems()).toEqual([]);
  });

  it.each([
    ["STRIPE_WEBHOOK_SECRET", "pk_test_abc", /STRIPE_WEBHOOK_SECRET/],
    ["STRIPE_WEBHOOK_SECRET", "", /STRIPE_WEBHOOK_SECRET/],
    ["STRIPE_SECRET_KEY", "pk_live_abc", /STRIPE_SECRET_KEY/],
    ["SUPABASE_SERVICE_ROLE_KEY", "", /SUPABASE_SERVICE_ROLE_KEY/],
    ["NEXT_PUBLIC_SUPABASE_URL", "", /NEXT_PUBLIC_SUPABASE_URL/],
    ["RESEND_API_KEY", "abc", /RESEND_API_KEY/],
    ["EMAIL_FROM", "", /EMAIL_FROM/],
  ])("flags %s=%j", (name, value, message) => {
    vi.stubEnv(name, value);
    expect(configProblems().join("\n")).toMatch(message);
  });

  it("accepts restricted keys", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "rk_live_abc");
    expect(configProblems()).toEqual([]);
  });

  it("requires a test recipient when sending from resend.dev", () => {
    vi.stubEnv("EMAIL_FROM", "Drive Nosy Boraha <onboarding@resend.dev>");
    expect(configProblems().join()).toMatch(/resend\.dev/);
    vi.stubEnv("EMAIL_TEST_RECIPIENT", "volana.design@gmail.com");
    expect(configProblems()).toEqual([]);
  });

  it("forbids redirecting customer emails in production", () => {
    vi.stubEnv("EMAIL_TEST_RECIPIENT", "volana.design@gmail.com");
    expect(configProblems()).toEqual([]); // fine locally and on previews
    vi.stubEnv("VERCEL_ENV", "production");
    expect(configProblems().join()).toMatch(/EMAIL_TEST_RECIPIENT/);
  });

  it("requires APP_URL in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("APP_URL", "");
    expect(configProblems().join()).toMatch(/APP_URL/);
  });
});

describe("checkPaymentReadiness", () => {
  it("is ready when Stripe has an enabled endpoint for this app with the needed events", async () => {
    expect(await checkPaymentReadiness(APP)).toEqual({ ready: true, problems: [] });
  });

  it("accepts endpoints subscribed to all events", async () => {
    h.listEndpoints.mockResolvedValue({ data: [endpoint(URL_, ["*"])] });
    expect((await checkPaymentReadiness(APP)).ready).toBe(true);
  });

  it.each([
    ["no endpoint", [], /No Stripe webhook endpoint/],
    ["another URL", [endpoint("https://old.example.com/api/stripe/webhook")], /No Stripe webhook endpoint/],
    ["disabled", [{ ...endpoint(URL_), status: "disabled" }], /disabled/],
    ["missing events", [endpoint(URL_, ["checkout.session.completed"])], /missing events: checkout.session.async_payment_succeeded/],
  ])("is not ready with %s", async (_n, data, message) => {
    h.listEndpoints.mockResolvedValue({ data });
    const r = await checkPaymentReadiness(APP);
    expect(r.ready).toBe(false);
    expect(r.problems.join()).toMatch(message);
  });

  it("is not ready when Stripe cannot be reached (fail closed)", async () => {
    h.listEndpoints.mockRejectedValue(new Error("Invalid API Key"));
    const r = await checkPaymentReadiness(APP);
    expect(r.ready).toBe(false);
    expect(r.problems.join()).toMatch(/Invalid API Key/);
  });

  it("reports config problems without calling Stripe", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "pk_test_abc");
    expect((await checkPaymentReadiness(APP)).ready).toBe(false);
    expect(h.listEndpoints).not.toHaveBeenCalled();
  });

  it("skips the endpoint check for localhost (stripe listen)", async () => {
    expect((await checkPaymentReadiness("http://localhost:3000")).ready).toBe(true);
    expect(h.listEndpoints).not.toHaveBeenCalled();
  });

  it("caches a successful endpoint check, but never a failed one", async () => {
    h.listEndpoints.mockResolvedValueOnce({ data: [] });
    expect((await checkPaymentReadiness(APP)).ready).toBe(false);
    expect((await checkPaymentReadiness(APP)).ready).toBe(true);
    expect((await checkPaymentReadiness(APP)).ready).toBe(true);
    expect(h.listEndpoints).toHaveBeenCalledTimes(2);
  });
});
