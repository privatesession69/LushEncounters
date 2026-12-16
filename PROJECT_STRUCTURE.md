# Project structure
- `src/types.ts`: data models.
- `src/data.ts`: mock data (10 trainers, 5 areas, 6 expertise categories, sample bookings) and `seed()`.
- `src/store.ts`: LocalStorage-backed store with safe initialization (swap for API later).
- `src/services.ts`: booking, payment, cancellation, expiry, notification engine, settings (single business-logic entry point).
- `src/lib/pricing.ts`: the only price calculation. `src/lib/availability.ts`: slot generation and overlap validation.
- `src/pages/Extras.tsx`: trainer profile/availability editors, calendar, admin panels (trainers, QRIS, customers, default prices).
- `src/lib/image.ts`: image downsizing; `src/lib/validation.ts`: Zod schemas.
- `src/components.tsx`: layout, demo account selector, shared UI. `src/pages/`: Public, Booking (booking flow + payment), Dashboards (customer, trainer, admin).
- `wrangler.jsonc`: Cloudflare Workers static-assets config (serves `dist`, SPA fallback; the `name` must match the Cloudflare project name). `tests/logic-check.ts`: business-rule checks; `tests/ui.test.tsx`: UI tests.
Deviation from suggested structure: fewer, larger files to keep the prototype compact.

- `src/backend.ts`: selects demo (`store.ts`/`services.ts`) or live (`live.ts`) data layer at build time (`VITE_LIVE`, set by `.env.live`). `src/pages/Auth.tsx`: login/register (live). `worker/`: API; `migrations/`: D1 schema; `wrangler.live.jsonc`: live config; `wrangler.test.jsonc`: local test config with a fake database id.
