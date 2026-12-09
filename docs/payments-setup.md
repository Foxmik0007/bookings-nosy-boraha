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

## Testing locally

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook   # prints a whsec_ for .env.local
npm run dev
```

Book a car, pay with test card `4242 4242 4242 4242`, and check that the booking turns `confirmed`
and the confirmation email arrives. To test expiry: `stripe trigger checkout.session.expired` won't match a real
booking, so instead expire one from the Dashboard (Checkout Session → Expire).
