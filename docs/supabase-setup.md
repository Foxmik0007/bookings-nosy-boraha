# Supabase setup

## 1. Create a project
Create a project at [supabase.com](https://supabase.com).

## 2. Run the schema
In **SQL Editor**, paste and run [`supabase/schema.sql`](../supabase/schema.sql).

This creates:

- `cars` — inventory
- `bookings` — reservations (availability is derived from pending/confirmed rows)
- seed cars + sample blocked date ranges
- RLS enabled with **no anon policies** (browser cannot hit tables directly)

## 3. Env vars
Copy [`.env.example`](../.env.example) to `.env.local` and fill values from  
**Project Settings → API**:

```bash
cp .env.example .env.local
```

| Variable | Where used |
|----------|------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Server API client |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Reserved for future client use; not required for current routes |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** — used by `/api/cars` and `/api/bookings` |

Never expose the service role key to the browser.

## 4. Restart and test
```bash
npm run dev
```

- Open the app — cars should load from Supabase.
- Complete a booking — a `pending` row should appear in **Table Editor → bookings**.
- Reload — those dates should show as unavailable for that car.

## API behavior

- `GET /api/cars` — active cars + unavailable dates from overlapping bookings
- `POST /api/bookings` — validates input, checks conflicts, inserts `pending` booking

The React app still talks only to Next.js routes; only those routes talk to Supabase.
