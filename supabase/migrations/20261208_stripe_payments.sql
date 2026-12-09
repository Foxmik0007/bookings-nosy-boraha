-- Automated Stripe billing: run once in the Supabase SQL Editor on the
-- existing project (schema.sql already includes these columns for new projects).

alter table public.bookings
  add column if not exists locale text,
  add column if not exists amount_total numeric(10, 2),
  add column if not exists stripe_checkout_session_id text,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists payment_link_sent_at timestamptz,
  add column if not exists paid_at timestamptz,
  add column if not exists confirmation_sent_at timestamptz;

create unique index if not exists bookings_stripe_checkout_session_id_key
  on public.bookings (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;
