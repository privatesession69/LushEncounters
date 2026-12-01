# Deployment guide
1. Download and extract `personal-trainer-booking-v1.zip`.
2. Install Node.js 18+ and run `npm install` inside the folder.
3. Run locally: `npm run dev`.
4. Build: `npm run build` (output in `dist/`).
5. Create a GitHub repository and push: `git init && git add . && git commit -m "init" && git branch -M main && git remote add origin <repo-url> && git push -u origin main`.
6. In Cloudflare dashboard: Workers & Pages > Create > Pages > Connect to Git, select the repository.
7. Build settings: framework preset Vite (or None), build command `npm run build`, output directory `dist`.
8. Deploy. Every push to `main` redeploys automatically.
9. Open the `*.pages.dev` URL and test deep links (e.g. `/trainers/t1`): `public/_redirects` (`/* /index.html 200`) handles SPA routing.
10. Run the demo flow: customer books, submits proof; switch to Admin Demo and approve; switch to Trainer Demo to see the Telegram demo notification.
Optional: `npm test` and `npm run lint` before pushing.
Note: this guide has not been executed against a real GitHub/Cloudflare account.
