# Automated booking payments (Stripe + email)

## Flow

1. Customer clicks **Book** → `POST /api/bookings`
   - validates input, checks date conflicts, recomputes the price on the server
   - inserts a `pending` booking (this holds the dates)
   - creates a Stripe Checkout Session (valid 24h) tagged with `booking_id`
   - emails the payment link to the customer (Resend) and returns it to the page (**Pay now** button)
2. Customer pays on Stripe → Stripe calls `POST /api/stripe/webhook`
   - `checkout.session.completed` / `async_payment_succeeded` (paid) → booking `confirmed`, `paid_at` set,
     confirmation email to the customer, optional heads-up to `STAFF_NOTIFICATION_EMAIL`
   - `checkout.session.expired` / `async_payment_failed` → booking `cancelled`, dates released
3. Stripe redirects the customer back to `/?payment=success` (or `cancelled`).
   This page is informational only; the webhook is the source of truth.

The customer is charged in the currency they selected, using the fixed rates in `app/lib/currency.ts`
(the same total shown on the page).

## One-time setup

1. **Database**: run `supabase/migrations/20261208_stripe_payments.sql` in the Supabase SQL Editor.
2. **Stripe**
   - Create a restricted key with *Checkout Sessions: Write* → `STRIPE_SECRET_KEY`.
   - Developers → Webhooks → Add endpoint `https://bookings-nosy-boraha.vercel.app/api/stripe/webhook` with events
     `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.async_payment_failed`, `checkout.session.expired`.
     Copy its signing secret → `STRIPE_WEBHOOK_SECRET`.
3. **Email**: create a Resend account, verify the `nosy-boraha.com` domain (DNS records), create an API key →
   `RESEND_API_KEY`, and set `EMAIL_FROM` to an address on that domain.
4. **Vercel**: add every variable from `.env.example` (including `SUPABASE_SERVICE_ROLE_KEY` and `APP_URL`), then redeploy.

## Automated tests

```bash
npm test          # run once
npm run test:watch
```

Tests never touch real services: Supabase is replaced by an in-memory fake
(`tests/helpers/fakeSupabase.ts`), Stripe's API and Resend are mocked, and webhook
requests are signed with Stripe's own test-signature helper.

| File | Covers |
|------|--------|
| `tests/unit/dates.test.ts` | day counts (DST, leap years), booking window, overlaps |
| `tests/unit/pricing.test.ts` | server price = UI estimate in every currency, whole cents |
| `tests/unit/bookingEmails.test.ts` | EN/FR emails, payment link, HTML escaping, staff email |
| `tests/unit/mailer.test.ts` | Resend request, `EMAIL_TEST_RECIPIENT` redirect, errors |
| `tests/api/bookings.test.ts` | validation, conflicts, Checkout Session params, rollback when Stripe fails, email failure |
| `tests/api/stripeWebhook.test.ts` | signatures, confirm + emails, retries/idempotency, unpaid/expired/failed sessions |

## Testing with real services (locally)

While `nosy-boraha.com` is being verified in Resend, `.env.local` uses:

```bash
EMAIL_FROM="Drive Nosy Boraha <onboarding@resend.dev>"
EMAIL_TEST_RECIPIENT=volana.design@gmail.com   # every email is redirected here
```

`onboarding@resend.dev` can only deliver to the Resend account owner, so `EMAIL_TEST_RECIPIENT`
sends every email there; the subject starts with `[TEST → <real recipient>]`.
**Remove `EMAIL_TEST_RECIPIENT` and switch `EMAIL_FROM` to your domain before going live.**

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook   # its whsec_ goes in STRIPE_WEBHOOK_SECRET
npm run dev
```

Book a car, pay with test card `4242 4242 4242 4242`, and check that the booking turns `confirmed`
and both emails arrive. To test expiry, expire the Checkout Session from the Stripe Dashboard.
Note: local bookings are written to the Supabase project in `.env.local` and hold the car's dates
until paid or expired (24h).
