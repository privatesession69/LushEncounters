# Test report
## Executed (actual results)
| Check | Result |
|---|---|
| `tsc --noEmit` (strict) | passed |
| `npm run lint` (ESLint + typescript-eslint + react-hooks) | passed, 0 problems |
| `npm run build` | passed |
| `npm run build:preview` (single-file) | passed; file contains no external URLs |
| `tests/logic-check.ts` | 18/18 passed |
| `npm test` (vitest + jsdom, rendering the real app) | 10/10 passed |

## Spec section 16 acceptance tests
Automated (logic script and/or jsdom UI test):
1 home renders; 2-3 area filter; 4 unavailable profile; 5-7 package, Priority +25% (Rp1.250.000 shown); 8-12 date/slot, location, summary, booking and code; 13-14 payment page and proof submission; 15-17 admin approval -> CONFIRMED; 18-19 trainer sees booking and TELEGRAM DEMO notification; 21 conflicting slot rejected (also at final step); 22 expiry after deadline (logic script); 23 cancellation (logic script); 24 admin edits trainer price; 25 trainer blocks dates / availability; 26 profile edit with validation; 27 gallery capped at 3; 30 demo reset (logic script).
Implemented, verified only through code paths, not by a test: 20 (customer sees payment confirmation notification), 28 (persistence: LocalStorage write on every commit; no refresh test).
## Not verified
- Visual/responsive checks at 375, 768, 1024 and 1440 px: no browser was available in this environment, so the mobile layout (item 29) has NOT been viewed. It is built with responsive Tailwind classes only.
- Real GitHub/Cloudflare deployment and `*.pages.dev` deep-link behavior.
- jsdom cannot decode images, so image downsizing (`readImage`) is mocked in UI tests; it has not been run against real files.
- The hosted preview was published but not clicked through by me.

## Live version (executed locally on the Workers runtime via `wrangler dev --local`)
| Check | Result |
|---|---|
| `tsc --noEmit`, `npm run typecheck:worker`, `npm run lint` | passed |
| `npm run build` (demo) and `npm run build:live` | passed |
| `npm test` (demo UI 10 + Jakarta time rules 6; live UI file skipped without `LIVE_BASE`) | 16/16 passed (9 live tests skipped) |
| `wrangler deploy --dry-run` with the demo `wrangler.jsonc` and the new `public/_headers` | accepted (no API validation; real deploy not run) |
| `node tests/live-api.mjs` | 101/101 passed |
| `docs/setup-database.sql` vs. `wrangler d1 migrations apply` on empty local databases | identical tables and indexes |
| `npm run test:live` (real React app in live mode against the running Worker) | 9/9 passed |

API checks cover: registration/login/logout, cookie flags, CSRF checks, role permissions, ownership isolation, trainer creation, slots, priority price, overlap rejection, 4 simultaneous requests for one slot (exactly 1 wins), proof, approval, notifications, cancellation + refund status, expiry, settings (surcharge change applies to new bookings), trainer self-edit, trainers cannot change their own prices/visibility, gallery cap of 3, image validation, admin prices/default prices/apply defaults, QRIS add/activate/remove (hidden from guests), customers list, inactive trainers.
Security checks: 5 failed logins lock an account for that IP (429 + Retry-After) while the same account still logs in from another IP; registration limit 10/hour/IP; change password (wrong current, weak, same as old, success, other devices signed out, old password rejected); admin reset of customer and trainer passwords revokes their sessions; customers cannot reset; nosniff header on API; `_headers` served on static assets.
Telegram checks (against a mock Bot API, not real Telegram): link deep link, one-time and 15-minute codes, webhook secret verification (403 without/with wrong secret), private chats only, `/start CODE` links, `/stop` unlinks, booking/payment/verification messages reach the right chat, customers never messaged, failed delivery retried, admin status and webhook registration (sends secret_token and allowed_updates), no messages after unlinking.
UI checks (live): guest redirected to log in and returned to the booking page after registering; booking through the UI with priority price; QRIS page; proof submission; the taken slot disappears for another customer; admin approves in the UI; trainer sees the notification; trainer availability toggle persists; customer changes password on the Account page and signs in with the new one; customer cannot open the admin dashboard.

## NOT verified
- Real Telegram (only a mock server was used: message formatting limits, bot privacy settings, delivery latency) and `setWebhook` against Telegram's real servers.
- Anything on real Cloudflare: remote D1, cron trigger firing, `run_worker_first` routing with real assets, PBKDF2 CPU limits on the free plan, the dashboard steps in LIVE_GUIDE.md.
- Visual/responsive layout in a real browser (none available here), real image downsizing (mocked/unsupported in jsdom), Safari cookies, load testing.
- Accessibility beyond labelled controls and roles used in tests; no screen-reader testing.
