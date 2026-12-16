# Personal Trainer Booking Platform (Phase 1 prototype)
Interactive prototype: customers book Jakarta personal trainers; trainer and admin dashboards; everything runs in the browser (LocalStorage + mock data). No backend, no credentials, no paid services.

**Stack:** React 18, Vite, TypeScript (strict), Tailwind CSS v4, React Router, Lucide, React Hook Form, Zod.

## Run
```
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build to dist/
npm run preview
npm test                              # UI tests (vitest + jsdom, 10 tests)
npx --yes tsx tests/logic-check.ts    # business-rule checks (18 assertions)
npm run lint
npm run build:preview                 # single-file in-memory-router build (dist-preview/index.html)
```
## Demo login
Use the **DEMO** selector in the header: Customer Demo (Aulia Rahma), Trainer Demo (Raka Pratama), Admin Demo. This is NOT secure authentication.
## Reset demo data
Admin dashboard > "Reset demo data". (Or clear the `ptb.v1` key in LocalStorage.)
## Deploy
See DEPLOYMENT_GUIDE.md. Build command `npm run build`; deploy command `npx wrangler deploy`. `wrangler.jsonc` serves `dist` with single-page-application fallback (do NOT add a `public/_redirects` with `/* /index.html 200`: Cloudflare rejects it as an infinite loop).

## Live version
The same app also builds in **live** mode (`npm run build:live`): real login, shared data via a Cloudflare Worker + D1 (`worker/`, `migrations/`). Setup, local run and go-live steps: LIVE_GUIDE.md. The demo (`npm run build`, `wrangler.jsonc`) is unchanged and remains the default.

## Features beyond the basics
Trainer: calendar (14 days), weekly days and hours, blocked dates, profile editor (RHF + Zod), profile photo, gallery capped at 3. Admin: create/edit trainers (expertise, areas, mode, gyms, availability), per-trainer and default prices, customers with history, QRIS placeholder upload and active selection, section sidebar. Mobile: bottom navigation, chip section nav, sticky booking bar.

## Known limitations
- Mock trainers have no seeded photos (initials avatars); photos and gallery come from uploads, stored as downsized data URLs in LocalStorage (about 5 MB browser limit).
- Payment proof preview works for images only; PDFs store the file name only.
- The hosted preview (`pt-booking-preview.html`) uses an in-memory router, so refreshing returns to the home page (data persists); the Cloudflare build uses real URLs.
- Blocking a date does not cancel existing bookings. Booking interval changes affect new bookings only.
- Expiry runs while a tab is open (every 3 s and on load); a real backend would use Cron Triggers.
- Cancellation policy (assumption): free until payment verified; confirmed bookings only 24h or more before start; verified payments become REFUNDED (simulated).
- Demo login is not secure authentication. QRIS and Telegram are simulations.
