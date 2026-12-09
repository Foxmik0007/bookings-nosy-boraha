import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARS, createFakeDb, type FakeDb } from "@/tests/helpers/fakeSupabase";

const h = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  sendEmail: vi.fn(),
  retrieveEvent: vi.fn(),
}));

vi.mock("@/app/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db.client }));
vi.mock("@/app/lib/mailer", () => ({ sendEmail: h.sendEmail }));
// Real signature verification, but no network: events.retrieve is mocked.
vi.mock("@/app/lib/stripe", async (importOriginal) => {
  const { default: StripeSdk } = await import("stripe");
  const real = new StripeSdk("sk_test_dummy");
  return {
    ...(await importOriginal<typeof import("@/app/lib/stripe")>()),
    getStripe: () => ({ webhooks: real.webhooks, events: { retrieve: h.retrieveEvent } }),
  };
});

import { POST } from "@/app/api/stripe/webhook/route";

const SECRET = "whsec_test_secret";
const stripe = new Stripe("sk_test_dummy");
const BOOKING_ID = "11111111-2222-4333-8444-555555555555";

function booking(overrides: Record<string, unknown> = {}) {
  return {
    id: BOOKING_ID,
    car_id: "rav4",
    start_date: "2027-01-10",
    end_date: "2027-01-12",
    pickup_time: "09:00",
    currency: "USD",
    full_name: "Jane Doe",
    email: "jane@example.com",
    phone: null,
    hotel: "Chez Maggie",
    additional_info: null,
    status: "pending",
    locale: "fr",
    amount_total: "210.60",
    stripe_checkout_session_id: "cs_test_123",
    stripe_payment_intent_id: null,
    payment_link_sent_at: "2027-01-01T00:00:00Z",
    paid_at: null,
    confirmation_sent_at: null,
    created_at: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

function session(overrides: Record<string, unknown> = {}) {
  return {
    id: "cs_test_123",
    object: "checkout.session",
    payment_status: "paid",
    payment_intent: "pi_test_123",
    client_reference_id: BOOKING_ID,
    metadata: { booking_id: BOOKING_ID },
    ...overrides,
  };
}

function stripeEvent(type: string, object: unknown, id = "evt_test") {
  return { id, object: "event", type, data: { object } };
}

function deliver(type: string, object: unknown, opts: { secret?: string; signature?: string | null; id?: string } = {}) {
  const payload = JSON.stringify(stripeEvent(type, object, opts.id));
  const signature =
    opts.signature === undefined
      ? stripe.webhooks.generateTestHeaderString({ payload, secret: opts.secret ?? SECRET })
      : opts.signature;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signature) headers["stripe-signature"] = signature;
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", headers, body: payload }));
}

const row = () => h.db.tables.bookings[0];
const sentTo = () => h.sendEmail.mock.calls.map((c) => c[0].to);

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("STAFF_NOTIFICATION_EMAIL", "team@example.com");
  h.db = createFakeDb({ cars: CARS.map((c) => ({ ...c })), bookings: [booking()] });
  h.sendEmail.mockReset().mockResolvedValue(undefined);
  h.retrieveEvent.mockReset().mockRejectedValue(new Error("No such event"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("signature verification", () => {
  it("rejects forged events (bad signature and unknown to Stripe)", async () => {
    const res = await deliver("checkout.session.completed", session(), { secret: "whsec_wrong", id: "evt_forged" });
    expect(res.status).toBe(400);
    expect(h.retrieveEvent).toHaveBeenCalledWith("evt_forged");
    expect(row().status).toBe("pending");
    expect(h.sendEmail).not.toHaveBeenCalled();
  });
  it("rejects requests without a signature that Stripe does not know", async () => {
    expect((await deliver("checkout.session.completed", session(), { signature: null })).status).toBe(400);
  });
  it("does not query Stripe for malformed or unhandled bodies", async () => {
    for (const [type, id] of [["customer.created", "evt_1"], ["checkout.session.completed", "not-an-id"]]) {
      const res = await deliver(type, session(), { secret: "whsec_wrong", id });
      expect(res.status).toBe(400);
    }
    expect(h.retrieveEvent).not.toHaveBeenCalled();
  });
  it("acknowledges event types it does not handle", async () => {
    const res = await deliver("customer.created", { id: "cus_1", object: "customer" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
  });
});

describe("wrong STRIPE_WEBHOOK_SECRET (genuine Stripe event)", () => {
  it.each([
    ["the secret is wrong", { secret: "whsec_wrong" }],
    ["the secret is a publishable key", { secret: "whsec_irrelevant" }, "pk_test_123"],
    ["the secret is missing", {}, ""],
  ] as const)("still confirms the paid booking when %s, and alerts the team", async (_n, opts, envSecret?: string) => {
    if (envSecret !== undefined) vi.stubEnv("STRIPE_WEBHOOK_SECRET", envSecret);
    const genuine = stripeEvent("checkout.session.completed", session(), "evt_genuine1");
    h.retrieveEvent.mockResolvedValue(genuine);

    const res = await deliver("checkout.session.completed", session(), { ...opts, id: "evt_genuine1" });
    expect(res.status).toBe(200);
    expect(row().status).toBe("confirmed");
    expect(row().confirmation_sent_at).toEqual(expect.any(String));
    const subjects = h.sendEmail.mock.calls.map((c) => c[0].subject);
    expect(subjects[0]).toBe("[Action needed] Stripe webhook secret is wrong");
    expect(sentTo()).toEqual(["team@example.com", "jane@example.com", "team@example.com"]);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("ACTION NEEDED"));
  });

  it("uses Stripe's copy of the event, not the unverified body", async () => {
    // The body claims "paid", but Stripe says the session is still unpaid.
    h.retrieveEvent.mockResolvedValue(
      stripeEvent("checkout.session.completed", session({ payment_status: "unpaid" }), "evt_genuine2")
    );
    const res = await deliver("checkout.session.completed", session(), { secret: "whsec_wrong", id: "evt_genuine2" });
    expect(res.status).toBe(200);
    expect(row().status).toBe("pending");
  });

  it("uses the Stripe copy's type too", async () => {
    h.retrieveEvent.mockResolvedValue(stripeEvent("customer.created", { id: "cus_1" }, "evt_genuine3"));
    const res = await deliver("checkout.session.completed", session(), { secret: "whsec_wrong", id: "evt_genuine3" });
    expect(res.status).toBe(400);
    expect(row().status).toBe("pending");
  });
});

describe.each(["checkout.session.completed", "checkout.session.async_payment_succeeded"])(
  "%s (paid)",
  (type) => {
    it("confirms the booking and emails the customer and the team", async () => {
      const res = await deliver(type, session());
      expect(res.status).toBe(200);
      expect(row()).toMatchObject({
        status: "confirmed",
        stripe_payment_intent_id: "pi_test_123",
        stripe_checkout_session_id: "cs_test_123",
      });
      expect(row().paid_at).toEqual(expect.any(String));
      expect(row().confirmation_sent_at).toEqual(expect.any(String));

      expect(sentTo()).toEqual(["jane@example.com", "team@example.com"]);
      const customerEmail = h.sendEmail.mock.calls[0][0];
      expect(customerEmail.subject).toMatch(/^Réservation confirmée/); // booking locale = fr
      expect(customerEmail.text).toContain("Toyota RAV4");
      expect(customerEmail.text).toContain("US$210,60");
    });
  }
);

describe("idempotency", () => {
  it("does not confirm or email twice when Stripe retries the event", async () => {
    await deliver("checkout.session.completed", session());
    const firstPaidAt = row().paid_at;
    await deliver("checkout.session.completed", session());
    await deliver("checkout.session.async_payment_succeeded", session());
    expect(h.sendEmail).toHaveBeenCalledTimes(2); // customer + team, once
    expect(row().paid_at).toBe(firstPaidAt);
  });

  it("returns 500 when the customer email fails, then emails on the retry", async () => {
    h.sendEmail.mockRejectedValueOnce(new Error("Resend down"));
    const first = await deliver("checkout.session.completed", session());
    expect(first.status).toBe(500); // Stripe will retry
    expect(row().status).toBe("confirmed");
    expect(row().confirmation_sent_at).toBeNull();

    const retry = await deliver("checkout.session.completed", session());
    expect(retry.status).toBe(200);
    expect(row().confirmation_sent_at).toEqual(expect.any(String));
    // Customer and team emails go out in parallel; the retry re-sends both with
    // the same idempotency keys, so Resend delivers the team email only once.
    expect(sentTo()).toEqual(["jane@example.com", "team@example.com", "jane@example.com", "team@example.com"]);
    const teamKeys = h.sendEmail.mock.calls.filter((c) => c[0].to === "team@example.com").map((c) => c[0].idempotencyKey);
    expect(new Set(teamKeys).size).toBe(1);
  });

  it("does not fail the webhook if only the team email fails", async () => {
    h.sendEmail.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("bad staff address"));
    const res = await deliver("checkout.session.completed", session());
    expect(res.status).toBe(200);
    expect(row().confirmation_sent_at).toEqual(expect.any(String));
  });

  it("skips the team email when STAFF_NOTIFICATION_EMAIL is not set", async () => {
    vi.stubEnv("STAFF_NOTIFICATION_EMAIL", "");
    await deliver("checkout.session.completed", session());
    expect(sentTo()).toEqual(["jane@example.com"]);
  });
});

describe("edge cases", () => {
  it("waits for async_payment_succeeded when the session completes unpaid", async () => {
    const res = await deliver("checkout.session.completed", session({ payment_status: "unpaid" }));
    expect(res.status).toBe(200);
    expect(row().status).toBe("pending");
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it("finds the booking through client_reference_id when metadata is missing", async () => {
    await deliver("checkout.session.completed", session({ metadata: {} }));
    expect(row().status).toBe("confirmed");
  });

  it("does not re-book a cancelled booking that gets paid (manual follow-up)", async () => {
    h.db.tables.bookings = [booking({ status: "cancelled" })];
    const res = await deliver("checkout.session.completed", session());
    expect(res.status).toBe(200);
    expect(row().status).toBe("cancelled");
    expect(h.sendEmail).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("ACTION NEEDED"));
  });

  it("ignores sessions for unknown bookings", async () => {
    const res = await deliver("checkout.session.completed", session({ metadata: { booking_id: "nope" }, client_reference_id: null }));
    expect(res.status).toBe(200);
    expect(row().status).toBe("pending");
  });

  it("returns 500 (so Stripe retries) when the database is unavailable", async () => {
    h.db.failNext("bookings");
    expect((await deliver("checkout.session.completed", session())).status).toBe(500);
    expect(row().status).toBe("pending");
  });
});

describe.each(["checkout.session.expired", "checkout.session.async_payment_failed"])(
  "%s",
  (type) => {
    it("cancels the unpaid booking so the dates are free again", async () => {
      const res = await deliver(type, session({ payment_status: "unpaid" }));
      expect(res.status).toBe(200);
      expect(row().status).toBe("cancelled");
      expect(h.sendEmail).not.toHaveBeenCalled();
    });

    it("never cancels a confirmed booking", async () => {
      h.db.tables.bookings = [booking({ status: "confirmed" })];
      await deliver(type, session());
      expect(row().status).toBe("confirmed");
    });

    it("leaves the booking alone if it belongs to a newer Checkout Session", async () => {
      h.db.tables.bookings = [booking({ stripe_checkout_session_id: "cs_test_newer" })];
      await deliver(type, session());
      expect(row().status).toBe("pending");
    });

    it("still releases the booking when its session id was never saved", async () => {
      h.db.tables.bookings = [booking({ stripe_checkout_session_id: null })];
      await deliver(type, session());
      expect(row().status).toBe("cancelled");
    });
  }
);

describe("wrong-secret alert", () => {
  it("uses one idempotency key per event so retries are deduplicated", async () => {
    h.retrieveEvent.mockImplementation(async (id: string) =>
      stripeEvent("checkout.session.completed", session({ payment_status: "unpaid" }), id)
    );
    await deliver("checkout.session.completed", session(), { secret: "whsec_wrong", id: "evt_a1" });
    await deliver("checkout.session.completed", session(), { secret: "whsec_wrong", id: "evt_b2" });
    const keys = h.sendEmail.mock.calls.map((c) => c[0].idempotencyKey);
    expect(keys).toEqual(["webhook-secret-mismatch/evt_a1", "webhook-secret-mismatch/evt_b2"]);
  });
});

describe("efficiency", () => {
  it("confirms a paid booking with 2 writes and no extra reads (car name is joined in)", async () => {
    await deliver("checkout.session.completed", session());
    expect(h.db.queries).toEqual(["bookings:update", "bookings:update"]);
    expect(h.sendEmail.mock.calls[0][0].text).toContain("Toyota RAV4");
  });

  it("handles a retry of an already-confirmed booking with 2 queries and no emails", async () => {
    h.db.tables.bookings = [booking({ status: "confirmed", confirmation_sent_at: "2027-01-01T00:00:00Z" })];
    await deliver("checkout.session.completed", session());
    expect(h.db.queries).toEqual(["bookings:update", "bookings:select"]);
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it("sends the customer and team emails in parallel", async () => {
    const releases: Array<() => void> = [];
    h.sendEmail.mockImplementation(() => new Promise<void>((r) => releases.push(r)));
    const pending = deliver("checkout.session.completed", session());
    await new Promise((r) => setTimeout(r, 0));
    expect(h.sendEmail).toHaveBeenCalledTimes(2); // both started before either finished
    releases.forEach((r) => r());
    expect((await pending).status).toBe(200);
  });

  it("releases an expired booking with a single write", async () => {
    await deliver("checkout.session.expired", session({ payment_status: "unpaid" }));
    expect(h.db.queries).toEqual(["bookings:update"]);
  });
});
