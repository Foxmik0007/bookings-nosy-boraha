import { REQUIRED_WEBHOOK_EVENTS } from "@/app/lib/paymentReadiness";

/** A complete, valid configuration: payments are "ready" with these. */
export const READY_ENV: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  STRIPE_SECRET_KEY: "sk_test_dummy",
  STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "Drive Nosy Boraha <bookings@nosy-boraha.com>",
  EMAIL_TEST_RECIPIENT: "",
  VERCEL_ENV: "",
  APP_URL: "https://bookings.example.com",
};

export function endpoint(url: string, events: string[] = [...REQUIRED_WEBHOOK_EVENTS]) {
  return { id: "we_test", url, status: "enabled", enabled_events: events };
}
