# WDW Companion

Live Walt Disney World wait times with **email-only** alerts, installable on Android (PWA).

- `source/app.jsx` – the app (edit this)
- `source/template.html` – page shell; `/*APP*/` is replaced with the compiled app
- `public/` – everything served by Cloudflare Pages (manifest, icons, `sw.js`, built `index.html`)
- `build.mjs` – compiles source into `public/index.html`
- `worker/` – Cloudflare Worker: stores watch lists in KV, cron every 2 min checks waits, sends email via Resend

## Build
    npm install
    npm run build

## Cloudflare Pages
- Build command: `npm run build`
- Build output directory: `public`

## Worker (one-time setup)
    cd worker
    npx wrangler kv namespace create WDW_KV     # paste the id into wrangler.toml
    # edit FROM_EMAIL (Resend-verified domain) and ALLOWED_ORIGIN in wrangler.toml
    npx wrangler secret put RESEND_API_KEY
    npx wrangler deploy

After that, pushes to `main` that touch `worker/` auto-deploy via GitHub Actions. Add repo secrets
`CLOUDFLARE_API_TOKEN` (Workers edit permission) and `CLOUDFLARE_ACCOUNT_ID`.

## Install on Android
Open the site in Chrome → tap **Install app on this phone** (or Chrome menu → Install app).
Tip: set Gmail notifications for the alerts address to high priority.
