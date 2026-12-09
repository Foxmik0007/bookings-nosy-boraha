/**
 * Minimal transactional email sender (Resend HTTP API, no SDK needed).
 * Env:
 *   RESEND_API_KEY
 *   EMAIL_FROM            address on a domain verified in Resend
 *                         (or "onboarding@resend.dev" while testing)
 *   EMAIL_REPLY_TO        optional default reply-to
 *   EMAIL_TEST_RECIPIENT  TEST ONLY: send every email to this address instead
 *                         of the real recipient (onboarding@resend.dev can only
 *                         deliver to the Resend account owner).
 */
export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Resend dedupes sends with the same key for 24h (safe on webhook retries). */
  idempotencyKey?: string;
};

export async function sendEmail(email: OutgoingEmail): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    throw new Error("Missing RESEND_API_KEY or EMAIL_FROM");
  }

  // While testing, reroute everything and keep the intended recipient visible.
  const testRecipient = process.env.EMAIL_TEST_RECIPIENT?.trim();
  const to = testRecipient || email.to;
  const subject = testRecipient
    ? `[TEST → ${email.to}] ${email.subject}`
    : email.subject;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(email.idempotencyKey
        ? { "Idempotency-Key": email.idempotencyKey }
        : {}),
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html: email.html,
      text: email.text,
      reply_to: email.replyTo ?? process.env.EMAIL_REPLY_TO ?? undefined,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Email send failed (${res.status}): ${detail.slice(0, 300)}`);
  }
}
