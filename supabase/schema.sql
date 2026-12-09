-- Run in Supabase SQL Editor (or via CLI).
-- Creates cars + bookings and seeds sample inventory.

create extension if not exists pgcrypto;

create table if not exists public.cars (
  id text primary key,
  name text not null,
  daily_rate_eur numeric(10, 2) not null check (daily_rate_eur >= 0),
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  car_id text not null references public.cars (id),
  start_date date not null,
  end_date date not null,
  pickup_time text not null,
  currency text not null,
  full_name text not null,
  email text not null,
  phone text,
  hotel text,
  additional_info text,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  -- Stripe billing (see supabase/migrations/20261208_stripe_payments.sql)
  locale text,
  amount_total numeric(10, 2),
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  payment_link_sent_at timestamptz,
  paid_at timestamptz,
  confirmation_sent_at timestamptz,
  constraint bookings_valid_range check (end_date >= start_date)
);

create index if not exists bookings_car_active_dates_idx
  on public.bookings (car_id, start_date, end_date)
  where status in ('pending', 'confirmed');

create unique index if not exists bookings_stripe_checkout_session_id_key
  on public.bookings (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

-- Optional: block public direct access; API uses service role.
alter table public.cars enable row level security;
alter table public.bookings enable row level security;

-- No anon policies = browser cannot read/write tables directly.
-- Server routes use SUPABASE_SERVICE_ROLE_KEY and bypass RLS.

insert into public.cars (id, name, daily_rate_eur, active)
values
  ('civic', 'Honda Civic', 45, true),
  ('rav4', 'Toyota RAV4', 65, true),
  ('model3', 'Tesla Model 3', 95, true),
  ('f150', 'Ford F-150', 80, true)
on conflict (id) do update
set
  name = excluded.name,
  daily_rate_eur = excluded.daily_rate_eur,
  active = excluded.active;

-- Sample blocked ranges (as confirmed bookings) so the calendar has gaps.
-- Dates are relative-friendly for mid-2026 demos; adjust if needed.
insert into public.bookings (
  car_id,
  start_date,
  end_date,
  pickup_time,
  currency,
  full_name,
  email,
  status
)
select *
from (
  values
    ('civic', date '2026-09-18', date '2026-09-20', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('civic', date '2026-09-27', date '2026-09-27', '10:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('civic', date '2026-10-03', date '2026-10-04', '08:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('rav4', date '2026-09-16', date '2026-09-17', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('rav4', date '2026-09-22', date '2026-09-24', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('rav4', date '2026-10-01', date '2026-10-01', '11:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('model3', date '2026-09-15', date '2026-09-15', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('model3', date '2026-09-21', date '2026-09-21', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('model3', date '2026-09-25', date '2026-09-26', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('model3', date '2026-10-05', date '2026-10-07', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('f150', date '2026-09-19', date '2026-09-20', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed'),
    ('f150', date '2026-09-28', date '2026-09-30', '09:00', 'EUR', 'Seed Block', 'seed@boraha.local', 'confirmed')
) as seed (
  car_id, start_date, end_date, pickup_time, currency, full_name, email, status
)
where not exists (
  select 1
  from public.bookings b
  where b.email = 'seed@boraha.local'
);

-- December 2026 mock bookings: each car covers at least 1/3 of the month
-- (11 of 31 days) with gaps left for testing new reservations.
insert into public.bookings (
  car_id,
  start_date,
  end_date,
  pickup_time,
  currency,
  full_name,
  email,
  phone,
  hotel,
  additional_info,
  status
)
select *
from (
  values
    ('civic', date '2026-12-02', date '2026-12-05', '09:00', 'EUR', 'Aina Rasoanaivo', 'aina.dec@boraha.local', '+261 34 00 12 01', 'Hotel Les Cocotiers', 'mock-december-2026', 'confirmed'),
    ('civic', date '2026-12-12', date '2026-12-14', '08:00', 'USD', 'Noah Patel', 'noah.dec@boraha.local', '+1 514 555 0142', 'Chez Maggie', 'mock-december-2026', 'pending'),
    ('civic', date '2026-12-20', date '2026-12-22', '10:00', 'CAD', 'Claire Dubois', 'claire.dec@boraha.local', '+1 438 555 0190', 'Princesse Bora', 'mock-december-2026', 'confirmed'),
    ('civic', date '2026-12-28', date '2026-12-29', '07:00', 'EUR', 'Hugo Bernard', 'hugo.dec@boraha.local', '+33 6 12 44 90 11', 'Le Recif', 'mock-december-2026', 'confirmed'),
    ('rav4', date '2026-12-01', date '2026-12-03', '09:00', 'EUR', 'Mialy Andria', 'mialy.dec@boraha.local', '+261 32 11 20 08', 'Hotel La Marina', 'mock-december-2026', 'confirmed'),
    ('rav4', date '2026-12-10', date '2026-12-13', '11:00', 'GBP', 'Owen Clarke', 'owen.dec@boraha.local', '+44 7700 900218', 'Vanilla Hotel', 'mock-december-2026', 'confirmed'),
    ('rav4', date '2026-12-18', date '2026-12-19', '06:00', 'USD', 'Sofia Martin', 'sofia.dec@boraha.local', '+1 212 555 0177', 'Boraha Village', 'mock-december-2026', 'pending'),
    ('rav4', date '2026-12-26', date '2026-12-28', '08:00', 'CAD', 'Etienne Gagnon', 'etienne.dec@boraha.local', '+1 418 555 0133', 'Les Hibiscus', 'mock-december-2026', 'confirmed'),
    ('model3', date '2026-12-04', date '2026-12-06', '10:00', 'EUR', 'Lina Morel', 'lina.dec@boraha.local', '+33 6 88 21 40 05', 'Hotel Les Cocotiers', 'mock-december-2026', 'confirmed'),
    ('model3', date '2026-12-11', date '2026-12-12', '09:00', 'USD', 'James Okonkwo', 'james.dec@boraha.local', '+1 647 555 0164', 'Chez Maggie', 'mock-december-2026', 'pending'),
    ('model3', date '2026-12-16', date '2026-12-19', '07:00', 'EUR', 'Hanta Razafy', 'hanta.dec@boraha.local', '+261 34 22 18 90', 'Princesse Bora', 'mock-december-2026', 'confirmed'),
    ('model3', date '2026-12-24', date '2026-12-26', '12:00', 'GBP', 'Amelia Wright', 'amelia.dec@boraha.local', '+44 7700 900441', 'Le Recif', 'mock-december-2026', 'confirmed'),
    ('model3', date '2026-12-31', date '2026-12-31', '08:00', 'CAD', 'Marc Tremblay', 'marc.dec@boraha.local', '+1 514 555 0188', 'Boraha Village', 'mock-december-2026', 'pending'),
    ('f150', date '2026-12-03', date '2026-12-04', '06:00', 'USD', 'Diego Alvarez', 'diego.dec@boraha.local', '+1 305 555 0119', 'Hotel La Marina', 'mock-december-2026', 'confirmed'),
    ('f150', date '2026-12-09', date '2026-12-12', '09:00', 'EUR', 'Tojo Ramanana', 'tojo.dec@boraha.local', '+261 33 09 44 21', 'Vanilla Hotel', 'mock-december-2026', 'confirmed'),
    ('f150', date '2026-12-17', date '2026-12-18', '11:00', 'CAD', 'Chloe Nguyen', 'chloe.dec@boraha.local', '+1 604 555 0126', 'Les Hibiscus', 'mock-december-2026', 'pending'),
    ('f150', date '2026-12-23', date '2026-12-25', '08:00', 'EUR', 'Pierre Lefevre', 'pierre.dec@boraha.local', '+33 6 45 10 77 02', 'Chez Maggie', 'mock-december-2026', 'confirmed'),
    ('starex', date '2026-12-05', date '2026-12-08', '07:00', 'EUR', 'Nirina Solofo', 'nirina.dec@boraha.local', '+261 32 55 18 03', 'Princesse Bora', 'mock-december-2026', 'confirmed'),
    ('starex', date '2026-12-14', date '2026-12-16', '10:00', 'USD', 'Hannah Brooks', 'hannah.dec@boraha.local', '+1 917 555 0155', 'Hotel Les Cocotiers', 'mock-december-2026', 'pending'),
    ('starex', date '2026-12-21', date '2026-12-23', '09:00', 'GBP', 'Oliver Hughes', 'oliver.dec@boraha.local', '+44 7700 900773', 'Le Recif', 'mock-december-2026', 'confirmed'),
    ('starex', date '2026-12-29', date '2026-12-30', '06:00', 'CAD', 'Lea Fortin', 'lea.dec@boraha.local', '+1 450 555 0194', 'Boraha Village', 'mock-december-2026', 'confirmed')
) as seed (
  car_id, start_date, end_date, pickup_time, currency, full_name, email, phone, hotel, additional_info, status
)
where not exists (
  select 1
  from public.bookings b
  where b.additional_info = 'mock-december-2026'
);
