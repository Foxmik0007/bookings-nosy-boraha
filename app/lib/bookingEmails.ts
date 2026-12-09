import { formatAmount, type Currency } from "@/app/lib/currency";
import type { OutgoingEmail } from "@/app/lib/mailer";

export type EmailLocale = "en" | "fr";

export type BookingEmailData = {
  bookingId: string;
  fullName: string;
  email: string;
  carName: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  days: number;
  /** Total in the charge currency (not EUR). */
  total: number;
  currency: Currency;
  locale: EmailLocale;
  phone?: string | null;
  hotel?: string | null;
  additionalInfo?: string | null;
};

const BRAND = "Drive Nosy Boraha";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(iso: string, locale: EmailLocale): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(
    locale === "fr" ? "fr-FR" : "en-GB",
    { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }
  );
}

function formatTotal(data: BookingEmailData): string {
  return formatAmount(data.total, data.currency, data.locale === "fr" ? "fr-FR" : "en-US");
}

function shortRef(bookingId: string): string {
  return bookingId.slice(0, 8).toUpperCase();
}

const copy = {
  en: {
    linkSubject: (ref: string) => `Complete your booking ${ref} — ${BRAND}`,
    hello: (name: string) => `Hello ${name},`,
    linkIntro:
      "Thank you for booking with Drive Nosy Boraha. Your car is held for you. To confirm the booking, please complete the payment using the secure Stripe link below.",
    linkCta: "Pay securely",
    linkExpiry:
      "This link is valid for 24 hours. If the payment is not completed by then, the booking is released automatically.",
    confirmedSubject: (ref: string) => `Booking confirmed ${ref} — ${BRAND}`,
    confirmedIntro:
      "We have received your payment. Your booking is confirmed! Here is a summary:",
    confirmedOutro:
      "We will be in touch before your pickup with the practical details. Reply to this email or message us on WhatsApp if you need anything.",
    ref: "Booking reference",
    car: "Car",
    dates: "Dates",
    pickup: "Pickup time",
    total: "Total",
    paid: "Paid",
    days: (n: number) => (n === 1 ? "1 day" : `${n} days`),
    signoff: "See you soon on Sainte Marie,",
  },
  fr: {
    linkSubject: (ref: string) => `Finalisez votre réservation ${ref} — ${BRAND}`,
    hello: (name: string) => `Bonjour ${name},`,
    linkIntro:
      "Merci d’avoir réservé chez Drive Nosy Boraha. Votre voiture vous est réservée. Pour confirmer la réservation, merci de régler le paiement via le lien sécurisé Stripe ci-dessous.",
    linkCta: "Payer en toute sécurité",
    linkExpiry:
      "Ce lien est valable 24 heures. Sans paiement d’ici là, la réservation est automatiquement libérée.",
    confirmedSubject: (ref: string) => `Réservation confirmée ${ref} — ${BRAND}`,
    confirmedIntro:
      "Nous avons bien reçu votre paiement. Votre réservation est confirmée ! En voici le récapitulatif :",
    confirmedOutro:
      "Nous vous contacterons avant la prise en charge avec les informations pratiques. Répondez à cet e-mail ou écrivez-nous sur WhatsApp pour toute question.",
    ref: "Référence",
    car: "Voiture",
    dates: "Dates",
    pickup: "Heure de prise en charge",
    total: "Total",
    paid: "Payé",
    days: (n: number) => (n === 1 ? "1 jour" : `${n} jours`),
    signoff: "À bientôt à Sainte-Marie,",
  },
} as const;

function summaryRows(data: BookingEmailData, totalLabel: string) {
  const c = copy[data.locale];
  return [
    [c.ref, shortRef(data.bookingId)],
    [c.car, data.carName],
    [
      c.dates,
      `${formatDate(data.startDate, data.locale)} → ${formatDate(data.endDate, data.locale)} (${c.days(data.days)})`,
    ],
    [c.pickup, data.pickupTime],
    [totalLabel, formatTotal(data)],
  ] as const;
}

function layout(bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<div style="background:#ffffff;padding:32px 28px;border-radius:8px">
<p style="margin:0 0 24px;font-size:18px;font-weight:bold">${BRAND}</p>
${bodyHtml}
</div></div></body></html>`;
}

function summaryHtml(rows: readonly (readonly [string, string])[]): string {
  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:20px 0;font-size:14px">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #e4e4e7;color:#71717a">${escapeHtml(k)}</td><td style="padding:8px 0;border-bottom:1px solid #e4e4e7;text-align:right;font-weight:600">${escapeHtml(v)}</td></tr>`
    )
    .join("")}</table>`;
}

function summaryText(rows: readonly (readonly [string, string])[]): string {
  return rows.map(([k, v]) => `${k}: ${v}`).join("\n");
}

export function paymentLinkEmail(
  data: BookingEmailData,
  checkoutUrl: string
): OutgoingEmail {
  const c = copy[data.locale];
  const rows = summaryRows(data, c.total);
  const html = layout(`
<p>${escapeHtml(c.hello(data.fullName))}</p>
<p style="line-height:1.5">${escapeHtml(c.linkIntro)}</p>
${summaryHtml(rows)}
<p style="text-align:center;margin:28px 0"><a href="${escapeHtml(checkoutUrl)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:6px;font-weight:bold">${escapeHtml(c.linkCta)}</a></p>
<p style="font-size:13px;color:#71717a;line-height:1.5">${escapeHtml(c.linkExpiry)}</p>
<p style="margin-top:28px">${escapeHtml(c.signoff)}<br>${BRAND}</p>`);
  const text = `${c.hello(data.fullName)}

${c.linkIntro}

${summaryText(rows)}

${c.linkCta}: ${checkoutUrl}

${c.linkExpiry}

${c.signoff}
${BRAND}`;
  return {
    to: data.email,
    subject: c.linkSubject(shortRef(data.bookingId)),
    html,
    text,
    idempotencyKey: `payment-link/${data.bookingId}`,
  };
}

export function bookingConfirmedEmail(data: BookingEmailData): OutgoingEmail {
  const c = copy[data.locale];
  const rows = summaryRows(data, c.paid);
  const html = layout(`
<p>${escapeHtml(c.hello(data.fullName))}</p>
<p style="line-height:1.5">${escapeHtml(c.confirmedIntro)}</p>
${summaryHtml(rows)}
<p style="line-height:1.5">${escapeHtml(c.confirmedOutro)}</p>
<p style="margin-top:28px">${escapeHtml(c.signoff)}<br>${BRAND}</p>`);
  const text = `${c.hello(data.fullName)}

${c.confirmedIntro}

${summaryText(rows)}

${c.confirmedOutro}

${c.signoff}
${BRAND}`;
  return {
    to: data.email,
    subject: c.confirmedSubject(shortRef(data.bookingId)),
    html,
    text,
    idempotencyKey: `booking-confirmed/${data.bookingId}`,
  };
}

/** Internal heads-up for the team (always English). */
export function staffPaidNotification(
  data: BookingEmailData,
  staffEmail: string
): OutgoingEmail {
  const rows: (readonly [string, string])[] = [
    ...summaryRows({ ...data, locale: "en" }, "Paid"),
    ["Customer", data.fullName],
    ["Email", data.email],
    ["Phone / WhatsApp", data.phone || "—"],
    ["Hotel", data.hotel || "—"],
    ["Notes", data.additionalInfo || "—"],
  ];
  return {
    to: staffEmail,
    subject: `New paid booking ${shortRef(data.bookingId)}: ${data.carName}, ${data.startDate} → ${data.endDate}`,
    html: layout(`<p>A booking was paid and confirmed automatically.</p>${summaryHtml(rows)}`),
    text: `A booking was paid and confirmed automatically.\n\n${summaryText(rows)}`,
    replyTo: data.email,
    idempotencyKey: `staff-paid/${data.bookingId}`,
  };
}
