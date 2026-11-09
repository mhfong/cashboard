# Agents

CashBoard is a static personal-finance preview. The git repository is `wallet`. The UI product name is CashBoard. This increment is a visual shell with sample figures. It does not authenticate, store passwords, or move money.

Commands below work in a Cursor cloud VM with Node.js 22 and npm. No secrets are required.

## Install

```bash
npm ci
```

## Run

```bash
npm run dev
```

Open http://127.0.0.1:5173 . The login screen is visual only. Choose **Enter CashBoard** to open the sample dashboard. Nothing typed into the password field is read, stored, or sent.

## Production build

```bash
npm run build
npm run preview
```

`npm run build` typechecks and writes the static site to `dist/`. Cloudflare Pages should use that directory. `public/_redirects` sends every path to `index.html` so client-side routes work.

## Checks

```bash
npm run typecheck
npm run lint
npm run test
npm run test:e2e
```

`npm run test` is Vitest. `npm run test:e2e` builds the production bundle and runs Playwright against `vite preview`. The smoke tests are unauthenticated: page load, login screen, public routes, and basic controls. Do not add passwords, tokens, or accounts to those tests.

Playwright writes an HTML report to `playwright-report/` and traces to `test-results/`. Both directories are gitignored. CI uploads them as artifacts.

## Debug

- App: `npm run dev` and use the browser console. Routes are `/`, `/login`, `/dashboard`, `/transactions`, `/billing`, `/investment`, and `/settings`.
- Types: `npm run typecheck`.
- Unit tests in watch mode: `npm run test:watch`.
- A failing browser trace:

```bash
npx playwright show-trace test-results/<test-folder>/trace.zip
```

- Lint one file after a change: `npx eslint src/pages/DashboardPage.tsx`.

## Hosting

Target: Cloudflare Pages as a static site.

- Build command: `npm run build`
- Output directory: `dist`
- Production branch: `main`
- Development / preview branch: `dev`

Do not add Cloudflare Pages Functions for auth or API. This app is a static SPA.

Connecting Pages from this environment needs a Cloudflare login, so it is not wired here. A person with access to the Cloudflare account has to create the project and turn on preview deployments.

## Future backend

The intended backend is Supabase Free: Postgres, Auth, and row level security so each ledger is isolated. Do not create or connect a Supabase project from the agent. Do not invent credentials. This increment does not call Supabase.

When a project exists later, put the URL and anon key in the host secret store (Cursor Secrets, or the CI secret store). Copy the names from `.env.example`. Leave the example values empty.

## Engineering

For all code we build or modify:

- Prefer clean, minimal, and structured code.
- Avoid unnecessary code and AI slop.
- Prefer small, focused modules.
- Make it easy to extend later.

The same convention is in `.cursor/rules/ledger.mdc`.

## Secrets

Never commit secrets, passwords, tokens, or filled-in env files. `.env` and `.env.*` are gitignored except `.env.example`, which contains empty placeholders and comments. CI workflows do not receive secrets and do not log in.

## CI

- Development CI (`.github/workflows/ci-development.yml`) runs on pushes to `dev` and on pull requests targeting `dev`.
- Production CI (`.github/workflows/ci-production.yml`) runs on pushes to `main` and on pull requests targeting `main`.

Both run the same hard gate: `npm ci`, typecheck, lint, unit tests, production build, and the unauthenticated Playwright smoke tests. The check name is `hard-gate`. A repository admin still has to mark those checks as required in branch protection; this repo does not commit that setting.
