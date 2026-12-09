import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Server-only Supabase client.
 *
 * Uses SUPABASE_SERVICE_ROLE_KEY so API routes (and the Stripe webhook, which
 * must update booking status) bypass RLS. Falls back to the publishable key so
 * an existing deployment keeps working until the service role key is set, but
 * the webhook cannot confirm bookings under RLS without it.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = serviceRoleKey || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"
    );
  }

  if (!client) {
    if (!serviceRoleKey) {
      console.warn(
        "SUPABASE_SERVICE_ROLE_KEY is not set; falling back to the publishable key. " +
          "Booking status updates from the Stripe webhook may be blocked by RLS."
      );
    }
    client = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return client;
}
