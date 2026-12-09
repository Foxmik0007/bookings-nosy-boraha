import { describe, expect, it } from "vitest";
import {
  bookingConfirmedEmail,
  paymentLinkEmail,
  staffPaidNotification,
  type BookingEmailData,
} from "@/app/lib/bookingEmails";

const base: BookingEmailData = {
  bookingId: "3f2a9c1e-1111-4000-8000-000000000000",
  fullName: "Jane Doe",
  email: "jane@example.com",
  carName: "Toyota RAV4",
  startDate: "2027-01-10",
  endDate: "2027-01-12",
  pickupTime: "09:00",
  days: 3,
  total: 210.6,
  currency: "USD",
  locale: "en",
};
const CHECKOUT = "https://checkout.stripe.com/c/pay/cs_test_123";

describe("paymentLinkEmail", () => {
  it("sends the checkout link and booking summary to the customer", () => {
    const m = paymentLinkEmail(base, CHECKOUT);
    expect(m.to).toBe("jane@example.com");
    expect(m.subject).toContain("3F2A9C1E");
    expect(m.html).toContain(`href="${CHECKOUT}"`);
    expect(m.text).toContain(CHECKOUT);
    expect(m.text).toContain("Toyota RAV4");
    expect(m.text).toContain("US$210.60");
    expect(m.text).toContain("3 days");
    expect(m.idempotencyKey).toBe(`payment-link/${base.bookingId}`);
  });

  it("is written in French for French customers", () => {
    const m = paymentLinkEmail({ ...base, locale: "fr" }, CHECKOUT);
    expect(m.subject).toMatch(/^Finalisez votre réservation/);
    expect(m.text).toContain("Bonjour Jane Doe");
    expect(m.text).toContain("US$210,60");
    expect(m.text).toContain("3 jours");
    expect(m.text).toContain("janvier");
  });

  it("escapes customer-provided text in the HTML", () => {
    const m = paymentLinkEmail({ ...base, fullName: `<img src=x onerror="alert(1)">` }, CHECKOUT);
    expect(m.html).not.toContain("<img");
    expect(m.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });
});

describe("bookingConfirmedEmail", () => {
  it("confirms the paid booking", () => {
    const m = bookingConfirmedEmail(base);
    expect(m.subject).toMatch(/^Booking confirmed 3F2A9C1E/);
    expect(m.text).toContain("Paid: US$210.60");
    expect(m.html).not.toContain("checkout.stripe.com");
    expect(m.idempotencyKey).toBe(`booking-confirmed/${base.bookingId}`);
  });
});

describe("staffPaidNotification", () => {
  it("goes to the team, in English, with the customer's contact details", () => {
    const m = staffPaidNotification(
      { ...base, locale: "fr", phone: "+261 34 00 00 000", hotel: "Chez Maggie" },
      "team@example.com"
    );
    expect(m.to).toBe("team@example.com");
    expect(m.replyTo).toBe("jane@example.com");
    expect(m.text).toContain("Phone / WhatsApp: +261 34 00 00 000");
    expect(m.text).toContain("Hotel: Chez Maggie");
    expect(m.text).toContain("Notes: —");
    expect(m.text).toContain("Booking reference");
  });
});
