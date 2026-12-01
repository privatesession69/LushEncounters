# Deployment guide (GitHub + Cloudflare Workers & Pages)
1. Push this folder to a GitHub repository (see README). `node_modules`, `dist` and `.env` are git-ignored.
2. Cloudflare dashboard > Workers & Pages > Create application > import the Git repository.
3. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Root directory: `/`.
4. `wrangler.jsonc` (in the repo root) tells Cloudflare to serve `dist/` as static assets with SPA fallback, so deep links like `/trainers/t1` work.
5. The `name` in `wrangler.jsonc` must equal the Worker/project name in Cloudflare (currently `lushencounters`). If you rename the project, change it here too.
6. Every push to `main` redeploys automatically. Open the `*.workers.dev` URL, then test a deep link directly.
Troubleshooting
- "Infinite loop detected" on `_redirects`: delete `public/_redirects`; the SPA fallback comes from `wrangler.jsonc`.
- Node: the Cloudflare build environment used Node 24 successfully; Node 18+ is required locally.
- `npm audit` warnings in the build log come from dev dependencies and do not affect the built site.
