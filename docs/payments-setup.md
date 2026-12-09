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

## Code map

Route files are thin HTTP adapters; the logic lives in focused modules:

| Module | Responsibility |
|--------|----------------|
| `app/api/bookings/route.ts` | read JSON → `parseBookingRequest` → `createBooking` → response |
| `app/api/stripe/webhook/route.ts` | `resolveWebhookEvent` → `applyCheckoutEvent` → 200 / 400 / 500 |
| `app/api/cars/route.ts` | cars + upcoming booked ranges (parallel) → calendar data |
| `app/lib/api/errors.ts` | error codes, HTTP status mapping, `BookingError` |
| `app/lib/bookings/validation.ts` | pure request validation/normalization |
| `app/lib/bookings/repository.ts` | every Supabase query (one round trip each) |
| `app/lib/bookings/createBooking.ts` | booking orchestration + rollback (fail closed) |
| `app/lib/bookings/fulfillment.ts` | confirm / release bookings from Stripe events |
| `app/lib/payments/checkout.ts` | Stripe Checkout create / expire |
| `app/lib/payments/webhookEvent.ts` | signature verification + Stripe API recovery |
| `app/lib/paymentReadiness.ts` | pre-flight configuration checks |
| `app/lib/notifications.ts` | customer / team emails and alerts |

Service calls per operation:

| Operation | Round trips |
|-----------|-------------|
| Create booking | `[readiness ‖ car ‖ conflict]` → insert → Stripe → email → 1 update (the endpoint check is cached 5 min) |
| Confirm payment | 1 conditional update returning the booking **with the car name** → customer ‖ team emails → 1 update |
| Release expired | 1 conditional update |
| `GET /api/cars` | `cars ‖ upcoming bookings` |

The date-conflict check runs in the database (`start_date <= end`, `end_date >= start`, `limit 1`)
instead of downloading every booking of the car.

## Fail-closed safeguards

Either the whole flow works, or the customer gets an error and **no payment link exists**:

1. **Pre-flight** (`app/lib/paymentReadiness.ts`), run before anything is saved, and on page load via
   `GET /api/payments/status` (the page then shows "online booking unavailable, contact us"). It requires:
   - `SUPABASE_SERVICE_ROLE_KEY`, a Stripe `sk_`/`rk_` key, a `whsec_` webhook secret, a `re_` Resend key, `EMAIL_FROM`
   - an email setup that reaches customers: `onboarding@resend.dev` only works with `EMAIL_TEST_RECIPIENT`,
     and `EMAIL_TEST_RECIPIENT` is **refused in production** (`VERCEL_ENV=production`), since customers would get nothing
   - an **enabled Stripe webhook endpoint at `APP_URL/api/stripe/webhook`** with the 4 checkout events
     (skipped for `localhost`, which uses `stripe listen`). A restricted key needs *Webhook Endpoints: Read*.
   Problems are logged as `Online payments are NOT ready: ...` in the server logs.
2. **Email before link**: the link is returned only after the email is accepted. If the email fails, the Stripe
   session is expired (it can no longer be paid) and the booking is cancelled.
3. **Wrong webhook secret can't lose a payment**: if a signature fails, the event is fetched from the Stripe API by id.
   Genuine events are processed normally and the team gets an "[Action needed] Stripe webhook secret is wrong" email;
   forged events (unknown to Stripe) are rejected with 400. A restricted key needs *Events: Read*.

## One-time setup

1. **Database**: run `supabase/migrations/20261208_stripe_payments.sql` in the Supabase SQL Editor.
2. **Stripe**
   - Create a restricted key with *Checkout Sessions: Write*, *Webhook Endpoints: Read* and *Events: Read* → `STRIPE_SECRET_KEY`.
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
**Remove `EMAIL_TEST_RECIPIENT` and switch `EMAIL_FROM` to your domain before going live**: in production,
bookings are refused while `EMAIL_TEST_RECIPIENT` is set. Preview deployments allow it, so you can test there.

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook   # its whsec_ goes in STRIPE_WEBHOOK_SECRET
npm run dev
```

Book a car, pay with test card `4242 4242 4242 4242`, and check that the booking turns `confirmed`
and both emails arrive. To test expiry, expire the Checkout Session from the Stripe Dashboard.
Note: local bookings are written to the Supabase project in `.env.local` and hold the car's dates
until paid or expired (24h).
