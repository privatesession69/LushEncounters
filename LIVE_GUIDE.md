# Live version (Cloudflare Worker + D1)
STATUS: stages 1 and 2 done. The React app has two build modes sharing the same screens:
- **Demo** (`npm run build`, default): LocalStorage, DEMO account selector. This is what is deployed today via `wrangler.jsonc`.
- **Live** (`npm run build:live`): real login/registration, shared data through the Worker API + D1. Uses `wrangler.live.jsonc`.
Telegram (done): real push notifications to trainers and admins (bot + webhook + one-time link codes, retried up to 3 times).
**For the step-by-step go-live walkthrough in Indonesian see `PANDUAN_GO_LIVE.md`.** The live version is meant to be deployed as a NEW Cloudflare project named `ptb-live` (the `name` in `wrangler.live.jsonc`), leaving the demo project untouched.
Security hardening (done): login/registration throttling, change password, admin password reset, expired-session cleanup, security headers.

## What the live version does
Customers register themselves; trainers are created by the admin (login email + temporary password); the admin account comes from Cloudflare secrets. Customers book (server-checked slots, atomic double-booking guard, Asia/Jakarta time), upload proof, cancel; admin verifies payments, edits trainers/prices/settings, manages QRIS images and sees customers; trainers manage their own profile, photo, gallery (max 3), weekly days/hours, blocked dates and availability, and see their bookings with notifications (in-app, labelled "TELEGRAM DEMO" until stage 3). Unpaid bookings expire automatically (cron every 5 min and on every read).

## Run it locally
```
npm install
cp .dev.vars.example .dev.vars                     # set ADMIN_EMAIL / ADMIN_PASSWORD
cp wrangler.live.jsonc wrangler.test.jsonc         # replace REPLACE_WITH_YOUR_D1_ID with any UUID (local only)
npx wrangler d1 migrations apply DB -c wrangler.test.jsonc --local      # applies migrations 0001-0004
npx wrangler dev -c wrangler.test.jsonc --local --port 8787     # terminal 1: API
npm run dev:live                                                  # terminal 2: app at http://localhost:5173 (proxies /api)
```
Tests: `npm test` (demo UI + Jakarta time rules), `npm run typecheck:worker`, and with the local API running: `node tests/live-api.mjs` (101 API checks, including a mock Telegram Bot API on port 8799) and `LIVE_BASE=http://localhost:8787 npm run test:live` (9 UI checks against the real API; start from a fresh database and use the admin from `.dev.vars`: admin@test.local / Adm1n-Test-Pass!).
Safari does not store `Secure` cookies on plain http://localhost; use Chrome or Firefox for local live testing.

## Go live (do these in order; the demo keeps working until step 6)
1. Cloudflare dashboard > Storage & Databases > D1 > Create database `ptb-db`. Copy the Database ID into `wrangler.live.jsonc` (`database_id`) and commit.
2. Apply the schema (all four migrations; or paste `docs/setup-database.sql` into the D1 console, but do not mix methods) to the remote database from your computer: `npx wrangler login`, then `npx wrangler d1 migrations apply DB -c wrangler.live.jsonc --remote`.
3. Project > Settings > Variables and Secrets: add `ADMIN_EMAIL` and `ADMIN_PASSWORD` as **Secrets** (long, unique password). Use the same Worker name as in `wrangler.live.jsonc` (`ptb-live`). Telegram (optional): also add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (any random 32+ character string of letters, digits, `_` `-`), redeploy, then use Admin > Telegram > Register webhook.
4. Project > Settings > Build: build command `npm run build:live`; deploy command `npx wrangler deploy -c wrangler.live.jsonc`.
5. The Worker now throttles logins itself (5 failed attempts per email+IP, 30 per IP, 50 per email, per 15 minutes; 10 registrations per IP per hour). Optionally add a Cloudflare rate-limiting rule for `/api/auth/*` as a second layer. Behind a shared office/campus IP many users share the per-IP limits.
   After your first login, change the admin password on the Account page (`/account`). The `ADMIN_PASSWORD` secret is only used to create the admin once; changing the secret later does not change the password.
6. Push to GitHub (or Retry build). Open the site, log in with the admin email/password, create trainers (Admin > Trainers and pricing), upload your real QRIS (Admin > QRIS), set prices.
7. Rollback: set the build/deploy commands back to `npm run build` and `npx wrangler deploy` and redeploy.
(Dashboard menu names can differ from these; follow Cloudflare's current UI. The remote D1 steps are untested by me.)

## Known gaps
- No self-service "forgot password" and no email verification (there is no email service). Passwords are changed on the Account page or reset by the admin (customer and trainer accounts), which signs the user out everywhere. There is no audit log of admin actions.
- Throttling lives in D1 (fixed windows). It slows guessing but is not a replacement for strong passwords; there are no 2FA, password-breach checks or CAPTCHA.
- Telegram only reaches trainers and admins (not customers), only in private chats; each person must press Start themselves. In-app notifications are polled every 8 seconds. Retries: 3 attempts per message within 10 minutes (retried on the next write request or the 5-minute cron).
- Trainer photos and payment-proof images are stored as small data URLs inside D1; the public trainer list therefore carries gallery images (fine for a few dozen trainers; move to R2 beyond that).
- Settings and QRIS are one JSON row: two admins saving at the same instant could overwrite each other.
- Package hours/labels, the 24h cancellation rule and the 7-day session length are fixed in code.
- `public/_headers` adds nosniff, same-origin referrer, no-framing and permissions headers. A full Content-Security-Policy is deliberately not set because I could not test it in a real browser; add one after testing.
- Verify the free-tier limits of Workers and D1 on Cloudflare's pricing page before launch.
- Personal data (names, emails) is stored: prepare a privacy notice and consent text (Indonesia's PDP Law); get legal advice for your business.
