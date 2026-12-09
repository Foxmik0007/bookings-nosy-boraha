import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARS, createFakeDb, type FakeDb } from "@/tests/helpers/fakeSupabase";
import { daysFromNow } from "@/tests/helpers/dates";

const h = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  createSession: vi.fn(),
  expireSession: vi.fn(),
  listEndpoints: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("@/app/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db.client }));
vi.mock("@/app/lib/mailer", () => ({ sendEmail: h.sendEmail }));
vi.mock("@/app/lib/stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/stripe")>()),
  getStripe: () => ({
    checkout: { sessions: { create: h.createSession, expire: h.expireSession } },
    webhookEndpoints: { list: h.listEndpoints },
  }),
}));

import { POST } from "@/app/api/bookings/route";
import { resetPaymentReadinessCache } from "@/app/lib/paymentReadiness";
import { READY_ENV, endpoint } from "@/tests/helpers/readyEnv";

const START = daysFromNow(10);
const END = daysFromNow(12); // 3 days

function body(overrides: Record<string, unknown> = {}) {
  return {
    locale: "en",
    carId: "rav4",
    startDate: START,
    endDate: END,
    pickupTime: "09:00",
    currency: "EUR",
    customer: { fullName: "  Jane Doe ", email: " Jane@Example.com ", phone: "+261 34 00 00 000" },
    ...overrides,
  };
}

function post(payload: unknown) {
  return POST(
    new Request("http://localhost:3000/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    })
  );
}

const bookings = () => h.db.tables.bookings;

beforeEach(() => {
  for (const [k, v] of Object.entries(READY_ENV)) vi.stubEnv(k, v);
  vi.stubEnv("APP_URL", "https://bookings.example.com/");
  resetPaymentReadinessCache();
  h.listEndpoints.mockReset().mockResolvedValue({
    data: [endpoint("https://bookings.example.com/api/stripe/webhook")],
  });
  h.expireSession.mockReset().mockResolvedValue({ status: "expired" });
  h.db = createFakeDb({ cars: CARS.map((c) => ({ ...c })), bookings: [] });
  h.createSession.mockReset().mockResolvedValue({
    id: "cs_test_123",
    url: "https://checkout.stripe.com/c/pay/cs_test_123",
  });
  h.sendEmail.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/bookings: validation", () => {
  it.each([
    ["invalid JSON", "{nope", "INVALID_JSON"],
    ["missing email", body({ customer: { fullName: "Jane" } }), "MISSING_FIELDS"],
    ["bad email", body({ customer: { fullName: "Jane", email: "jane@" } }), "INVALID_EMAIL"],
    ["past dates", body({ startDate: daysFromNow(-2), endDate: daysFromNow(1) }), "INVALID_DATES"],
    ["bad pickup time", body({ pickupTime: "15:00" }), "INVALID_PICKUP_TIME"],
    ["bad currency", body({ currency: "MGA" }), "INVALID_CURRENCY"],
  ])("rejects %s without touching Stripe or the DB", async (_name, payload, code) => {
    const res = await post(payload);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ errorCode: code });
    expect(bookings()).toHaveLength(0);
    expect(h.createSession).not.toHaveBeenCalled();
  });

  it("rejects unknown or inactive cars", async () => {
    for (const carId of ["nope", "old"]) {
      const res = await post(body({ carId }));
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ errorCode: "CAR_NOT_FOUND" });
    }
  });

  it("rejects dates that overlap a pending or confirmed booking", async () => {
    for (const status of ["pending", "confirmed"]) {
      h.db.tables.bookings = [{ id: "x", car_id: "rav4", start_date: END, end_date: daysFromNow(14), status }];
      const res = await post(body());
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ errorCode: "DATE_CONFLICT" });
    }
    expect(h.createSession).not.toHaveBeenCalled();
  });

  it("ignores cancelled bookings and other cars when checking conflicts", async () => {
    h.db.tables.bookings = [
      { id: "a", car_id: "rav4", start_date: START, end_date: END, status: "cancelled" },
      { id: "b", car_id: "civic", start_date: START, end_date: END, status: "confirmed" },
    ];
    const res = await post(body());
    expect(res.status).toBe(200);
  });
});

describe("POST /api/bookings: fail-closed pre-flight", () => {
  it.each([
    ["webhook secret is a publishable key", { STRIPE_WEBHOOK_SECRET: "pk_test_123" }],
    ["webhook secret missing", { STRIPE_WEBHOOK_SECRET: "" }],
    ["Supabase service role key missing", { SUPABASE_SERVICE_ROLE_KEY: "" }],
    ["Resend key missing", { RESEND_API_KEY: "" }],
    ["resend.dev sender without a test recipient", { EMAIL_FROM: "X <onboarding@resend.dev>", EMAIL_TEST_RECIPIENT: "" }],
    ["test recipient in production", { VERCEL_ENV: "production", EMAIL_TEST_RECIPIENT: "me@example.com" }],
  ])("refuses to book when %s: nothing saved, no Stripe session", async (_name, envOverrides) => {
    for (const [k, v] of Object.entries(envOverrides)) vi.stubEnv(k, v);
    const res = await post(body());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ errorCode: "PAYMENTS_UNAVAILABLE" });
    expect(bookings()).toHaveLength(0);
    expect(h.createSession).not.toHaveBeenCalled();
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["no endpoint is registered for this app", []],
    ["the endpoint is disabled", [{ ...endpoint("https://bookings.example.com/api/stripe/webhook"), status: "disabled" }]],
    ["the endpoint points elsewhere", [endpoint("https://other.example.com/api/stripe/webhook")]],
  ])("refuses to book when %s", async (_name, data) => {
    h.listEndpoints.mockResolvedValue({ data });
    const res = await post(body());
    expect(res.status).toBe(503);
    expect(bookings()).toHaveLength(0);
    expect(h.createSession).not.toHaveBeenCalled();
  });

  it("validates the input before checking payment readiness", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const res = await post(body({ pickupTime: "15:00" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/bookings: automated billing", () => {
  it("saves a pending booking, creates a Checkout Session and emails the link", async () => {
    const res = await post(body());
    expect(res.status).toBe(200);
    const json = await res.json();

    // DB row
    expect(bookings()).toHaveLength(1);
    const row = bookings()[0];
    expect(json).toEqual({
      ok: true,
      bookingId: row.id,
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_123",
      emailSent: true,
    });
    expect(row).toMatchObject({
      car_id: "rav4",
      status: "pending",
      full_name: "Jane Doe",
      email: "jane@example.com",
      currency: "EUR",
      locale: "en",
      amount_total: 195, // 3 days × €65
      stripe_checkout_session_id: "cs_test_123",
    });
    expect(row.payment_link_sent_at).toEqual(expect.any(String));

    // Stripe Checkout Session
    expect(h.createSession).toHaveBeenCalledTimes(1);
    const [params, options] = h.createSession.mock.calls[0];
    expect(params).toMatchObject({
      mode: "payment",
      customer_email: "jane@example.com",
      client_reference_id: row.id,
      locale: "en",
      metadata: { booking_id: row.id },
      payment_intent_data: { metadata: { booking_id: row.id } },
      success_url: `https://bookings.example.com/?payment=success&booking=${row.id}`,
      cancel_url: `https://bookings.example.com/?payment=cancelled&booking=${row.id}`,
      line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: 19500 } }],
    });
    expect(params).not.toHaveProperty("payment_method_types");
    expect(params.line_items[0].price_data.product_data.name).toBe("Toyota RAV4 (3 days)");
    const ttl = params.expires_at - Date.now() / 1000;
    expect(ttl).toBeGreaterThan(23.9 * 3600);
    expect(ttl).toBeLessThanOrEqual(24 * 3600);
    expect(options).toEqual({ idempotencyKey: `checkout/${row.id}` });

    // Email
    expect(h.sendEmail).toHaveBeenCalledTimes(1);
    const email = h.sendEmail.mock.calls[0][0];
    expect(email.to).toBe("jane@example.com");
    expect(email.text).toContain("https://checkout.stripe.com/c/pay/cs_test_123");
    expect(email.text).toContain("€195");
  });

  it("charges in the selected currency and writes French content for French customers", async () => {
    await post(body({ currency: "USD", locale: "fr" }));
    const [params] = h.createSession.mock.calls[0];
    expect(params.locale).toBe("fr");
    expect(params.line_items[0].price_data).toMatchObject({ currency: "usd", unit_amount: 21060 }); // 195 × 1.08
    expect(params.line_items[0].price_data.product_data.name).toBe("Toyota RAV4 (3 jours)");
    expect(bookings()[0]).toMatchObject({ currency: "USD", amount_total: 210.6, locale: "fr" });
    expect(h.sendEmail.mock.calls[0][0].subject).toMatch(/^Finalisez votre réservation/);
  });

  it("ignores any price sent by the client", async () => {
    await post({ ...body(), total: 1, dailyRate: 0.01, amount: 1 });
    expect(h.createSession.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(19500);
  });

  it("falls back to the request origin when APP_URL is not set", async () => {
    vi.stubEnv("APP_URL", "");
    await post(body());
    expect(h.createSession.mock.calls[0][0].success_url).toMatch(/^http:\/\/localhost:3000\/\?payment=success/);
    // localhost uses `stripe listen`, so no registered endpoint is required
    expect(h.listEndpoints).not.toHaveBeenCalled();
  });

  it("cancels the booking (releasing the dates) when Stripe fails", async () => {
    h.createSession.mockRejectedValue(new Error("Stripe is down"));
    const res = await post(body());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ errorCode: "PAYMENT_SETUP_FAILED" });
    expect(bookings()[0].status).toBe("cancelled");
    expect(h.sendEmail).not.toHaveBeenCalled();
    expect(h.expireSession).not.toHaveBeenCalled(); // no session was created

    // The same dates can be booked again straight away.
    h.createSession.mockResolvedValue({ id: "cs_test_2", url: "https://checkout.stripe.com/2" });
    expect((await post(body())).status).toBe(200);
  });

  it("keeps the booking payable if only the final bookkeeping write fails", async () => {
    // The email is already out with a valid link; the webhook finds the booking
    // through metadata.booking_id, and expiry can release it (session id null).
    h.db.failNext("bookings", "update");
    const res = await post(body());
    expect(res.status).toBe(200);
    expect(h.expireSession).not.toHaveBeenCalled();
    expect(bookings()[0].status).toBe("pending");
    expect(bookings()[0].stripe_checkout_session_id).toBeUndefined();
  });

  it("expires the session if Stripe returns one without a URL", async () => {
    h.createSession.mockResolvedValue({ id: "cs_test_nourl", url: null });
    const res = await post(body());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ errorCode: "PAYMENT_SETUP_FAILED" });
    expect(h.expireSession).toHaveBeenCalledWith("cs_test_nourl");
    expect(bookings()[0].status).toBe("cancelled");
  });

  it("never hands out a link when the email fails: link expired, booking cancelled", async () => {
    h.sendEmail.mockRejectedValue(new Error("Resend 403: domain not verified"));
    const res = await post(body());
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json).toEqual({ errorCode: "EMAIL_FAILED" });
    expect(JSON.stringify(json)).not.toContain("checkout.stripe.com");
    expect(h.expireSession).toHaveBeenCalledWith("cs_test_123");
    expect(bookings()[0].status).toBe("cancelled");
    expect(bookings()[0].payment_link_sent_at).toBeUndefined();

    // Dates are free again for the next attempt.
    h.sendEmail.mockResolvedValue(undefined);
    expect((await post(body())).status).toBe(200);
  });

  it("still cancels the booking if expiring the Stripe session fails", async () => {
    h.sendEmail.mockRejectedValue(new Error("Resend down"));
    h.expireSession.mockRejectedValue(new Error("Stripe down"));
    const res = await post(body());
    expect(res.status).toBe(502);
    expect(bookings()[0].status).toBe("cancelled");
  });

  it("returns SERVER_ERROR when the booking cannot be saved", async () => {
    h.db.failNext("bookings", "insert");
    const res = await post(body());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ errorCode: "SERVER_ERROR" });
    expect(h.createSession).not.toHaveBeenCalled();
  });
});

describe("POST /api/bookings: efficiency", () => {
  it("uses 4 queries: 2 parallel reads, the insert, and one final write", async () => {
    await post(body());
    expect(h.db.queries).toEqual(["cars:select", "bookings:select", "bookings:insert", "bookings:update"]);
  });

  it("runs the readiness check and both lookups in parallel", async () => {
    let releaseStripe!: (v: unknown) => void;
    h.listEndpoints.mockReturnValue(new Promise((r) => (releaseStripe = r)));
    const pending = post(body());
    await new Promise((r) => setTimeout(r, 0));
    // Stripe hasn't answered yet, but both DB reads have already run.
    expect(h.db.queries).toEqual(["cars:select", "bookings:select"]);
    releaseStripe({ data: [endpoint("https://bookings.example.com/api/stripe/webhook")] });
    expect((await pending).status).toBe(200);
  });

  it("caches the Stripe endpoint check across bookings", async () => {
    await post(body());
    await post(body({ carId: "civic" }));
    expect(h.listEndpoints).toHaveBeenCalledTimes(1);
  });
});
