# Boraha car rental booking — project overview

One-page car rental booking app built with **Next.js 16**, **React 19**, and **Tailwind CSS 4**. This document summarizes what was built, current features, gaps to production, and recommendations for security and quality.

---

## What we built (session summary)

Work progressed from a blank Create Next App scaffold to a working booking flow:

1. **Mock cars API** — `GET /api/cars` returns sample cars with unavailable dates.
2. **Booking UI** — car selection, pickup calendar (range), pickup time, Book CTA.
3. **Estimated total** — days × daily rate, shown after dates are chosen.
4. **Currency** — EUR (default), CAD, USD, GBP with fixed conversion rates from EUR.
5. **Customer form** — shown after pickup time; name + email required; phone, hotel, notes optional.
6. **Booking API** — `POST /api/bookings` validates and acknowledges the payload (logs server-side).
7. **Confirmation** — success message + “Back to home” reset.
8. **Email validation** — client and API checks; copy explains contact via email / WhatsApp.
9. **i18n** — English / French dictionaries; EN|FR toggle in the header.
10. **MVC-style components** — each UI piece split into controller + view.
11. **Calendar rules** — past dates blocked; unavailable dates blocked; max 1 year ahead; month nav clamped to current month … max month.
12. **UX polish** — centered layout/calendar, horizontal 4-column pickup-time grid, language toggle top-right.

---

## Current features

### Booking flow

1. Choose language (EN / FR) and currency.
2. Select a car (name + daily rate in selected currency).
3. Pick start and end dates on the calendar (unavailable / past / beyond-1-year disabled).
4. Choose pickup time (6:00–12:00) on a 4-column grid.
5. Fill customer details (full name, email required).
6. Review estimated total.
7. Submit **Book** → `POST /api/bookings` → confirmation screen.

### APIs

| Endpoint | Method | Role |
|----------|--------|------|
| `/api/cars` | GET | Active cars from Supabase + unavailable dates from bookings |
| `/api/bookings` | POST | Validates, conflict-checks, inserts a `pending` booking |

Browser → Next.js routes → Supabase (service role). No direct DB access from the client.

Setup: [`docs/supabase-setup.md`](./supabase-setup.md).

### i18n & money

- Strings live in [`app/i18n/dictionaries.ts`](../app/i18n/dictionaries.ts).
- Locale persisted in `localStorage` (`boraha-locale`).
- API rates treated as EUR; display converted with fixed rates in [`app/lib/currency.ts`](../app/lib/currency.ts).

### Architecture (components)

Each component folder follows the same pattern:

```text
ComponentName/
  ComponentName.controller.ts   # state & business logic → view model
  ComponentName.view.tsx        # presentational UI
  *.types.ts                    # view-model / prop types
  index.tsx                     # wires controller → view
```

| Component | Responsibility |
|-----------|----------------|
| `BookingForm` | Orchestrates booking state, fetch cars, submit booking |
| `CarPicker` | Selectable car list with localized names/rates |
| `PickupCalendar` | Month grid, availability, date-range rules |
| `LanguageSwitcher` | EN/FR header toggle |

Shared helpers: [`app/lib/types.ts`](../app/lib/types.ts), [`app/lib/email.ts`](../app/lib/email.ts), [`app/lib/currency.ts`](../app/lib/currency.ts).

### Run locally

```bash
cd boraha-bookibg
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Next steps to make it work properly

These are the minimum moves from “demo” to a usable product.

### 1. Real backend & data

- Replace mock cars with a real inventory/availability API (or DB).
- Persist bookings (Postgres, etc.) with status (`pending`, `confirmed`, `cancelled`).
- Recompute availability from existing bookings (avoid double-booking).
- Re-validate dates/availability **on the server** at submit time (calendar can be stale).

### 2. Real notifications & ops

- Send confirmation email to the customer (Resend, SES, etc.).
- Notify staff (email, Slack, WhatsApp Business API).
- Prefer WhatsApp only when a phone number is provided and consented.
- Store booking ID and show it on the confirmation screen.

### 3. Harden the booking contract

- Align client and server schemas (Zod recommended).
- Enforce: max 1-year window, no past dates, no overlap with unavailable ranges, pickup time whitelist.
- Return structured error codes (already started) and map them in i18n.

### 4. Product completeness

- Add deposit / payment (Stripe) or “request only” with clear unpaid status.
- Capture pickup/drop-off location if relevant.
- Terms & cancellation policy acceptance.
- Admin view to list/manage bookings.

### 5. Deploy & config

- Host on Vercel (or similar); set env vars for API keys and DB.
- Separate `dev` / `staging` / `prod` configs.
- Fix project folder name typo (`boraha-bookibg` → `boraha-booking`) when convenient.

---

## Security advice

### Must-haves before production

- **Never trust the client.** Recheck car id, dates, time, email, and totals on the server.
- **Rate-limit** `POST /api/bookings` (and preferably CAPTCHA / Turnstile) to stop spam.
- **Input limits** — max lengths on name, hotel, additional info; sanitize for stored XSS.
- **CORS / origin** — if the API is called from other domains, restrict allowed origins.
- **Secrets** — API keys only in env vars; never commit `.env`.
- **HTTPS only** in production.
- **Dependency hygiene** — keep Next/React updated; run `npm audit`.

### Strongly recommended

- **Zod (or similar)** for request validation on both API routes.
- **Idempotency key** on booking create to avoid duplicate submits.
- **Logging & monitoring** without PII leakage (mask email/phone in logs where possible).
- **CSRF** considerations if you move to cookie-based sessions later.
- **Privacy** — privacy policy; only collect needed fields; retention policy for bookings.
- **Consent** for WhatsApp contact (explicit checkbox).

### What not to rely on today

- Fixed FX rates (not live market rates).
- `console.log` of full booking payloads (fine for local mock; risky with real PII).
- Client-only email format checks.
- Mock unavailable dates that never update after a booking.

---

## Advice to make it better

### UX / product

- Show selected car summary (name, dates, time, total) above the Book button.
- Disable month arrows visually when at min/max month.
- Skeleton loaders instead of plain “Loading…”.
- Clear empty/error states for API failures with retry.
- Mobile pass: large tap targets, sticky Book CTA.

### Code quality

- Add unit tests for calendar rules, email validation, rental-day math, currency conversion.
- Add a few Playwright/Cypress flows (select car → dates → book → confirm).
- Extract API clients (`fetchCars`, `createBooking`) out of the controller.
- Consider `next-intl` if locale routing (`/en`, `/fr`) becomes a requirement.
- Live FX via a provider if currency accuracy matters; otherwise label rates as estimates.

### Design

- Align with Boraha brand (fonts, colors, imagery) when ready.
- Car photos and short descriptions from the API.
- Accessible focus states and keyboard support on calendar/time grid.

---

## Useful paths

| Path | Purpose |
|------|---------|
| `app/page.tsx` | Home page shell + language toggle |
| `app/components/BookingForm/` | Main booking orchestration |
| `app/api/cars/route.ts` | Cars + availability (Supabase) |
| `app/api/bookings/route.ts` | Booking intake + Stripe payment link |
| `app/api/stripe/webhook/route.ts` | Payment confirmation |
| `app/lib/bookings/`, `app/lib/payments/` | Booking and payment logic (see `docs/payments-setup.md` → Code map) |
| `app/i18n/dictionaries.ts` | EN/FR copy |
| `supabase/schema.sql` | DB schema + seed |
| `docs/supabase-setup.md` | Supabase setup steps |

---

*Last updated: mock APIs replaced with Supabase-backed route handlers. See `docs/supabase-setup.md` to connect a project.*
