import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/app/lib/mailer";

const email = {
  to: "customer@example.com",
  subject: "Booking confirmed",
  html: "<p>hi</p>",
  text: "hi",
  idempotencyKey: "booking-confirmed/abc",
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("EMAIL_FROM", "Drive Nosy Boraha <onboarding@resend.dev>");
  vi.stubEnv("EMAIL_TEST_RECIPIENT", "");
  vi.stubEnv("EMAIL_REPLY_TO", "");
  fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function sentRequest() {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) };
}

describe("sendEmail", () => {
  it("posts to Resend with auth, sender and idempotency key", async () => {
    await sendEmail(email);
    const { url, headers, body } = sentRequest();
    expect(url).toBe("https://api.resend.com/emails");
    expect(headers.Authorization).toBe("Bearer re_test_key");
    expect(headers["Idempotency-Key"]).toBe("booking-confirmed/abc");
    expect(body.from).toBe("Drive Nosy Boraha <onboarding@resend.dev>");
    expect(body.to).toEqual(["customer@example.com"]);
    expect(body.subject).toBe("Booking confirmed");
  });

  it("redirects every email to EMAIL_TEST_RECIPIENT and shows the real recipient", async () => {
    vi.stubEnv("EMAIL_TEST_RECIPIENT", "volana.design@gmail.com");
    await sendEmail(email);
    const { body } = sentRequest();
    expect(body.to).toEqual(["volana.design@gmail.com"]);
    expect(body.subject).toBe("[TEST → customer@example.com] Booking confirmed");
  });

  it("uses EMAIL_REPLY_TO unless the email sets its own", async () => {
    vi.stubEnv("EMAIL_REPLY_TO", "drive.nosy.boraha@gmail.com");
    await sendEmail(email);
    expect(sentRequest().body.reply_to).toBe("drive.nosy.boraha@gmail.com");
    fetchMock.mockClear();
    await sendEmail({ ...email, replyTo: "guest@example.com" });
    expect(sentRequest().body.reply_to).toBe("guest@example.com");
  });

  it("throws when Resend rejects the request", async () => {
    fetchMock.mockResolvedValue(new Response("domain not verified", { status: 403 }));
    await expect(sendEmail(email)).rejects.toThrow(/403.*domain not verified/);
  });

  it("throws when not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(sendEmail(email)).rejects.toThrow(/RESEND_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
