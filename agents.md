# Agents

CashBoard is a Vite + React + TypeScript personal-finance SPA. The GitHub repository is `mhfong/cashboard`. The UI product name is CashBoard. The hosting target is GitHub Pages at `https://mhfong.github.io/cashboard/` with Vite base `/cashboard/`.

The real ledger lives only in Supabase. Git holds dummy sample data only. Never commit personal ledger data, secrets, passwords, tokens, populated env files, or a `service_role` key.

Commands below work with Node.js 22 and npm.

## Install

```bash
npm ci
```

## Run

```bash
npm run dev
```

The Vite dev server uses base `/`, so local routes are unprefixed.

- If `.env` or `.env.local` has both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (anon/publishable only; never `service_role`), email/password Auth is on, Dev mode is hidden, and app routes stay closed until a valid session.
- If those values are empty, the app uses dummy data and a visual Dev/Prod fallback, and does not call Supabase.

Do not commit `.env` or `.env.local`. Copy names only from `.env.example`.

## Production build

```bash
npm run build
npm run preview
```

`npm run build` typechecks and writes the static site to `dist/` with base `/cashboard/`. `npm run preview` serves that build (for example `/cashboard/`).

## Checks

```bash
npm run typecheck
npm run lint
npm run test
npm run test:e2e
```

`npm run test` is Vitest. `npm run test:e2e` builds the production bundle and runs Playwright against `vite preview` at `/cashboard/`. Those smokes are unauthenticated dummy-data tests. Do not add passwords, tokens, or accounts to them.

Playwright writes a report to `playwright-report/` and traces to `test-results/`. Both directories are gitignored. CI uploads them as artifacts.

## Debug

- App: `npm run dev` and use the browser console. Routes are `/`, `/login`, `/dashboard`, `/transactions`, `/billing`, `/investment`, and `/settings` (prefixed with `/cashboard` on production builds).
- Types: `npm run typecheck`.
- Unit tests in watch mode: `npm run test:watch`.
- A failing browser trace:

```bash
npx playwright show-trace test-results/<test-folder>/trace.zip
```

- Lint one file after a change: `npx eslint src/pages/DashboardPage.tsx`.

## Hosting

Target: GitHub Pages as a static SPA, workflow `.github/workflows/pages.yml`.

- Triggers: push to `main`, and `workflow_dispatch`. It does not deploy from `dev` or from pull requests.
- Build command: `npm run build`, with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` injected from repository Actions secrets.
- Output directory: `dist`. The workflow copies `dist/index.html` to `dist/404.html` so client-side routes work on Pages.
- Repo Settings → Pages → Source must be GitHub Actions. This may still be unset.
- The GitHub repository is `mhfong/cashboard`. The app is built for `/cashboard/`. Confirm the live URL after Pages is enabled.

## Branch flow

Feature branches open a PR into `dev`. Development CI runs on that PR and on pushes to `dev`. Promote `dev` to `main` for Production CI and the Pages deploy.

## Backend

Supabase Free: Postgres, email/password Auth, and row level security so each ledger is isolated. Do not invent credentials or put a `service_role` key in the client, repo, or workflows.

## Engineering

For all code we build or modify:

- Prefer clean, minimal, and structured code.
- Avoid unnecessary code and AI slop.
- Prefer small, focused modules.
- Make it easy to extend later.
- Do not take screenshots, screen recordings, or walkthrough videos unless the user explicitly asked for them in the current request. Do not start a local or hosted preview in order to capture them. A request to test, preview, or verify the UI is not permission to screenshot.
- Always reply to the user in Cantonese (廣東話) no matter what language the user writes in or what the task is.

The same convention is in `.cursor/rules/ledger.mdc`.

## Secrets

Never commit secrets, passwords, tokens, or filled-in env files. `.env` and `.env.*` are gitignored except `.env.example`, which contains empty placeholders and comments. The CI hard-gate does not receive the Vite secrets and does not log in. The Pages workflow does read those two secrets at production build time so Auth can work on the deployed site.

## CI

- Development CI (`.github/workflows/ci-development.yml`) runs on pushes to `dev` and on pull requests targeting `dev`.
- Production CI (`.github/workflows/ci-production.yml`) runs on pushes to `main` and on pull requests targeting `main`.

Both run the same hard gate: `npm ci`, typecheck, lint, unit tests, production build, and the unauthenticated Playwright smoke tests. The check name is `hard-gate`. A repository admin still has to mark those checks as required in branch protection; this repo does not commit that setting.

Secret scan (`.github/workflows/secret-scan.yml`) runs on every push and pull request. It scans full git history with Gitleaks and rejects tracked env files, `service_role` or `sb_secret_` outside the docs that forbid them, and tracked csv or xlsx ledger dumps.
