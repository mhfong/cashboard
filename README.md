# CashBoard

CashBoard is a personal-finance SPA (Vite, React, TypeScript, Tailwind). The GitHub repository is `mhfong/cashboard`. The hosting target is GitHub Pages at `https://mhfong.github.io/cashboard/` (app base `/cashboard/`).

The real ledger lives only in Supabase (Postgres, email/password Auth, per-user RLS). This repo holds dummy sample data only. Never commit personal ledger data, secrets, passwords, tokens, or a `service_role` key. The client uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (anon/publishable only).

When those values are set, Dev mode is hidden, app routes stay closed until a valid session, and sign-in uses email/password. When they are empty, the app uses dummy data and a visual Dev/Prod fallback; CI and e2e stay unauthenticated.

Branch flow: feature branches open a PR into `dev` (Development CI) → promote `dev` to `main` (Production CI and the Pages deploy). The Pages workflow runs on push to `main` (and `workflow_dispatch`), injects the two Vite secrets at build time, and copies `dist/index.html` to `dist/404.html` for SPA fallback. Pages must be enabled (Source: GitHub Actions) before a deploy will go live.

Setup, test, and debug commands are in [agents.md](agents.md).
