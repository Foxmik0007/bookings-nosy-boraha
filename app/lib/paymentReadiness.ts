import { isLocalUrl } from "@/app/lib/appUrl";
import { getStripe } from "@/app/lib/stripe";

/**
 * Fail-closed pre-flight for online payments.
 *
 * A booking (and its Stripe payment link) is only created when everything the
 * rest of the flow depends on is configured: Supabase write access, Stripe
 * keys, a webhook endpoint Stripe can actually deliver to, and an email setup
 * that can reach real customers. Otherwise the customer gets an error and
 * nothing is charged.
 */

export const REQUIRED_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
] as const;

export type PaymentReadiness = { ready: boolean; problems: string[] };

/** Successful Stripe endpoint checks are cached per server instance. */
const ENDPOINT_CHECK_TTL_MS = 5 * 60 * 1000;
let endpointCheckCache: { url: string; until: number } | null = null;

export function resetPaymentReadinessCache() {
  endpointCheckCache = null;
}

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

/** Configuration problems that can be detected without calling any service. */
export function configProblems(): string[] {
  const problems: string[] = [];
  const isProduction = env("VERCEL_ENV") === "production";

  if (!env("NEXT_PUBLIC_SUPABASE_URL")) problems.push("NEXT_PUBLIC_SUPABASE_URL is not set.");
  if (!env("SUPABASE_SERVICE_ROLE_KEY")) {
    problems.push("SUPABASE_SERVICE_ROLE_KEY is not set (needed to confirm bookings from the webhook).");
  }

  if (!/^(sk|rk)_(test|live)_/.test(env("STRIPE_SECRET_KEY"))) {
    problems.push("STRIPE_SECRET_KEY must be a Stripe secret (sk_...) or restricted (rk_...) key.");
  }
  if (!env("STRIPE_WEBHOOK_SECRET").startsWith("whsec_")) {
    problems.push(
      "STRIPE_WEBHOOK_SECRET must be the endpoint's signing secret (whsec_...), not a pk_/sk_ key or another service's secret."
    );
  }

  if (!env("RESEND_API_KEY").startsWith("re_")) problems.push("RESEND_API_KEY must be a Resend API key (re_...).");
  const from = env("EMAIL_FROM");
  const testRecipient = env("EMAIL_TEST_RECIPIENT");
  if (!from.includes("@")) {
    problems.push("EMAIL_FROM is not set.");
  } else if (/@resend\.dev>?$/i.test(from) && !testRecipient) {
    problems.push(
      "EMAIL_FROM uses resend.dev, which can only deliver to the Resend account owner: customers would never get their emails. Verify your domain or set EMAIL_TEST_RECIPIENT for testing."
    );
  }
  if (isProduction && testRecipient) {
    problems.push(
      "EMAIL_TEST_RECIPIENT is set in production: customers' emails would be redirected away from them."
    );
  }
  if (isProduction && !env("APP_URL")) problems.push("APP_URL is not set in production.");

  return problems;
}

/** Checks Stripe has an enabled endpoint for this app with the needed events. */
async function webhookEndpointProblems(webhookUrl: string): Promise<string[]> {
  if (endpointCheckCache && endpointCheckCache.url === webhookUrl && endpointCheckCache.until > Date.now()) {
    return [];
  }

  let endpoints;
  try {
    endpoints = await getStripe().webhookEndpoints.list({ limit: 100 });
  } catch (err) {
    return [
      `Could not list Stripe webhook endpoints (${(err as Error).message}). A restricted key needs "Webhook Endpoints: Read".`,
    ];
  }

  const normalized = webhookUrl.replace(/\/+$/, "");
  const endpoint = endpoints.data.find((ep) => ep.url.replace(/\/+$/, "") === normalized);
  if (!endpoint) {
    return [`No Stripe webhook endpoint is registered for ${webhookUrl} in this Stripe mode.`];
  }
  if (endpoint.status !== "enabled") {
    return [`The Stripe webhook endpoint ${webhookUrl} is ${endpoint.status}.`];
  }
  const events = new Set(endpoint.enabled_events);
  const missing = events.has("*") ? [] : REQUIRED_WEBHOOK_EVENTS.filter((e) => !events.has(e));
  if (missing.length) {
    return [`The Stripe webhook endpoint ${webhookUrl} is missing events: ${missing.join(", ")}.`];
  }

  endpointCheckCache = { url: webhookUrl, until: Date.now() + ENDPOINT_CHECK_TTL_MS };
  return [];
}

export async function checkPaymentReadiness(appUrl: string): Promise<PaymentReadiness> {
  const problems = configProblems();

  // Stripe key problems make the API check meaningless; report config first.
  if (problems.length === 0) {
    if (isLocalUrl(appUrl)) {
      // Local development receives events through `stripe listen`, which has
      // no registered endpoint to check.
    } else {
      problems.push(...(await webhookEndpointProblems(`${appUrl}/api/stripe/webhook`)));
    }
  }

  return { ready: problems.length === 0, problems };
}
