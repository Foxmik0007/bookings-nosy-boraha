# Bookings, payments and emails

All backend work (database, Stripe Checkout, the Stripe webhook, and emails) now lives in
**[api-nosy-boraha](https://github.com/Foxmik0007/api-nosy-boraha)**. Its README covers setup, migrations,
webhooks, and the booking flow.

This app only:
- calls the API through `app/lib/apiClient.ts`:
  - `GET /v1/cars`
  - `GET /v1/payments/status`
  - `POST /v1/bookings`
- shows the payment link the API returns, and the `?payment=success|cancelled` page Stripe redirects back to

## Configuration

| Variable | |
|----------|--|
| `NEXT_PUBLIC_API_URL` | URL of api-nosy-boraha (e.g. `http://localhost:4000` locally) |

The API must allow this app's origin through its `FRONTEND_URL` / `CORS_ORIGINS`.

## Guardrails

- ESLint `no-restricted-imports` forbids `@supabase/*`, `stripe`, `resend`, and `pg` in this app.
- `tests/unit/noBackendAccess.test.ts` fails if a backend SDK, a backend secret name, or a backend host appears
  in the app, or if an `app/api` route is added.
