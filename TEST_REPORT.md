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
