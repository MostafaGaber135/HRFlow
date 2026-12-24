# HRFlow

Multi-tenant HR and attendance SaaS for companies in Egypt and the Arab world. Arabic-first (RTL) with an English (LTR) twin, light and dark themes. The design system and the clickable prototype live in [`docs/design`](docs/design/README-START-HERE.md).

## Stack

| Part     | Technology                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------- |
| Monorepo | pnpm workspaces: `apps/web`, `apps/api`, `packages/shared`                                      |
| Web      | React 19, Vite, TypeScript (strict), TanStack Router/Query/Table, Zustand, Tailwind + shadcn/ui |
| API      | NestJS 12 (ESM), Prisma 7 + PostgreSQL 17, Redis 7 + BullMQ                                     |
| Shared   | Zod schemas, domain constants and pure business rules used by both apps                         |
| Tests    | Vitest (unit/component), Supertest (API integration), Playwright (e2e + visual regression)      |
| Tooling  | ESLint (type-checked), Prettier, husky + lint-staged, GitHub Actions, Dependabot, gitleaks      |

## Folder map

```
apps/
  api/                 NestJS API
    prisma/            schema.prisma, migrations, seed (Nile Tech Solutions demo tenant)
    src/               config (env validation), database (Prisma), health, feature modules
  web/                 React + Vite app (features/<name>/{api,components,hooks,pages,schemas})
packages/
  shared/              permissions, domain enums, policy defaults, working-day and lateness rules
docker/                production images (API, migrations, web)
docs/                  design system, prototype, reference screens, deploy notes, security checklist
```

## Getting started

Requirements: Node 22+, pnpm 12, Docker.

The working copy lives at `C:\dev\hrflow`. Keep it outside OneDrive or any other synced folder: syncing `node_modules` and the Postgres bind files slows installs and can lock files mid-build. Nothing in the repo depends on that path; every command below runs from the repo root.

```bash
cd C:/dev/hrflow
cp .env.example .env        # then replace the JWT secrets (command is in the file)
pnpm install                # installs, builds @hrflow/shared, generates the Prisma client
pnpm db:up                  # PostgreSQL, Redis and Mailpit on localhost
pnpm --filter @hrflow/api db:deploy
pnpm db:seed                # demo tenant; every sample user gets SEED_DEFAULT_PASSWORD
pnpm dev                    # API on :3000 (/api/health), web on :5173
```

Sample users (all `@nile-tech.example`): `hoda.fathy` (company admin), `sara.ali` (IT manager), `ahmed.mohamed` (employee), and ten more from the design. Set `SEED_CONTENT_LANGUAGE=en` before seeding to write request reasons and comments in English (used by the English visual tests).

## Everyday commands

| Command                | What it does                                      |
| ---------------------- | ------------------------------------------------- |
| `pnpm lint`            | ESLint across the repo                            |
| `pnpm format:check`    | Prettier check (`pnpm format` to fix)             |
| `pnpm typecheck`       | `tsc --noEmit` in every package                   |
| `pnpm test`            | Vitest in every package                           |
| `pnpm db:migrate`      | Create/apply a migration in development           |
| `pnpm db:seed`         | Recreate the demo tenant (safe to repeat)         |
| `pnpm db:refresh-demo` | Make the demo tenant's data end today (see below) |

### Demo data up to today

The seed stops at the design's demo morning (14 Dec 2026). `pnpm db:refresh-demo` rebuilds the last 90 days of
attendance, the leave requests and their notifications for the 13 sample employees so that they end today. It
replaces any check-ins and requests made with those accounts while testing. It keeps users, passwords, roles,
company settings, and people you added yourself. The sample `medical-report.pdf` files are real PDFs you can open.

### Public demo

`DEMO_MODE=true` turns a server into a public demo of Nile Tech with one-click sign-in, almost no changes allowed and an
hourly reset. Off by default: [docs/DEMO.md](docs/DEMO.md).

## Design system and visual regression

- `pnpm dev`, then open <http://localhost:5173/design-system>: every UI primitive in the current
  language and theme, with working dialog, drawer, menu and toasts. It exists in development only
  (or in a build made with `VITE_ENABLE_DESIGN_SYSTEM=true`).
- `pnpm --filter @hrflow/web test:visual` screenshots each `docs/design/components/<Name>/preview.html`
  (served with `tokens.css` and `bundle.css`, as the design host renders it) next to its React replica
  at `/design-system/<name>`, in light and dark, and diffs them with pixelmatch. The diff % per
  comparison is written to `apps/web/e2e/visual/__output__/report.md`, with expected/actual/diff PNGs.
  The target is under 1%; any looser budget lives in `apps/web/e2e/visual/budgets.ts` with a reason.
- Screens (from Phase 2) are compared with the reference PNGs for Arabic-light and English-dark, and
  with screenshots of the HRFlowApp prototype for Arabic-dark and English-light.
  They run at 1440×900 @2x against a mocked `/api` (no backend needed). Two parts are masked
  because they differ on purpose: the sidebar menu of managers and admins (it follows permissions, so it is
  longer than the prototype's) and the office map (a real map instead of a drawing).
- Small controls (checkbox in every state, switch, badges, select, language switch, sign-in tabs) also get
  element-level comparisons: tight crops at 2x with a strict pixel threshold (0.05), in ar/en and
  light/dark, so a defect too small to move a full-screen diff still fails.
- `pnpm --filter @hrflow/web test:layout` checks that /login and /signup fit the viewport with no scrolling
  (1920x1080 down to 360x640, ar/en, light/dark, with and without validation errors). The minimum supported
  viewport is 320x640; below 640px tall the auth page scrolls instead of cutting off the form.
- `pnpm --filter @hrflow/web test:flows` runs signed-in flows on a mocked API: permission-gated routes, roles,
  employees, check-in, leave and approvals, reports and exports, notifications, and company settings.

## End-to-end tests and accessibility

- `pnpm test:e2e` runs whole stories with nothing mocked: the production web build, the real API and real mail through
  Mailpit (start `pnpm db:up` first). It uses its own database (`hrflow_e2e`) and ports (3100, 5190), so it never
  touches your data and can run next to `pnpm dev`. It deletes its own messages from Mailpit and no others. `E2E_BASE_URL=http://localhost:8080` points it at a running server.
- `pnpm --filter @hrflow/web test:a11y` audits every screen with axe (WCAG 2.2 A and AA), in both languages and themes
  and at phone width.

## Deploying

[`docs/DEPLOY.md`](docs/DEPLOY.md) covers the Docker setup and [`docs/SECURITY.md`](docs/SECURITY.md) what is protected
and how.

## Reports, background jobs and the office map

- **Exports**: `GET /api/reports/attendance/export?format=pdf|xlsx` builds the file on the server and streams it
  (needs `rp.export`). The PDF embeds its Arabic font, so nothing has to be installed on the server.
- **Jobs** run inside the API on a BullMQ queue in Redis: check-in reminders (every 5 minutes; sent from 10
  minutes before work starts until the grace period ends), the monthly report notice, and the yearly carry-over
  of unused annual leave. Each runs at most once per company and period, also with several API servers.
  `JOBS_ENABLED=false` turns them off for a server that should only answer requests.
- **Watch a job work** (development only): `pnpm jobs:run reminder`, `pnpm jobs:run monthly-report` or
  `pnpm jobs:run carry-over`. It sends the job through a real BullMQ queue for the demo company, twice, and prints
  what each run changed; the second run must change nothing. It picks a moment at which the job has work to do, or
  pass `--at "2027-01-01 00:05"` (company time). `--again` removes the result of an earlier run first, and
  `--email` picks another company by one of its users. Run `pnpm db:refresh-demo` first so last month has data.
- **Map tiles** come from OpenStreetMap unless the web build sets `VITE_MAP_TILE_URL`. The tile server sees which
  area is being viewed, and OpenStreetMap's public servers are not meant for production traffic: use your own
  provider there.

- **Payroll** ([`docs/PAYROLL.md`](docs/PAYROLL.md)): salaries with history, a monthly run that is locked once approved,
  payslips as a page and a PDF, and an Excel summary. For the owner only, unless the owner opens it. Tax and social
  insurance are typed in, never calculated.

## Signing in locally

- With `pnpm dev` running (web on 5173, API on 3000), open <http://localhost:5173> and either create a
  company on the sign-up tab or sign in as a seeded user (password: `SEED_DEFAULT_PASSWORD`).
- The sign-in page has no shortcut buttons: type the seeded email and the password.

## Accounts and e-mail

- **Codes, not links.** Sign-up, "Forgot password?", invites and a new address are each confirmed with a 6-digit code:
  valid 10 minutes, for one use and 5 attempts, a new one after 60 seconds. The company and its admin exist only after
  the code is confirmed. Links in e-mails only open the right page with the address filled in; they carry no secret.
- Answers never tell whether an address has an account. Somebody who signs up with a known address gets the same page,
  and the owner of the address an e-mail saying so.
- A new password signs the person out everywhere (on their profile page: everywhere else) and is announced by e-mail.
- **Language**: the profile's, else this device's choice, else the browser's, else the company's, else English. Every
  e-mail is written in one language: its reader's. The admin picks an invited person's first language.
- **Profile** (`/profile`, from the avatar menu): picture, names, phone, language, theme (kept on the device),
  notifications in the app and by e-mail, password, address and signed-in devices. Pictures are redrawn on the server
  without their metadata and only colleagues can load them.
- Locally nothing is really sent: `pnpm db:up` also starts Mailpit, and every message appears at
  <http://localhost:8025>.
- **See every e-mail**: `pnpm mail:preview` writes all of them in both languages to `apps/api/mail-preview/index.html`
  without sending; `pnpm mail:test --all` sends them to a made-up address in Mailpit.
- **No mail?** `pnpm mail:test` checks the queue, the mail server and the running API one by one and sends a test
  message. The API also says at startup whether mail is ready, and logs each mail it sends without the address.
- Mail is sent by the process that runs the background jobs, so at least one server needs `JOBS_ENABLED=true`.
- **Real delivery**: set `MAIL_MODE=smtp` with `SMTP_URL`, `MAIL_FROM_ADDRESS` and `MAIL_FROM_NAME`
  (the API refuses to start without them; `MAIL_REPLY_TO` is optional; production requires smtp and `WEB_APP_URL`). Outside production, real
  delivery refuses demo and test domains. `pnpm mail:send-test <address>` sends one test e-mail per language after a
  y/N question. Provider, sender domain, SPF/DKIM/DMARC and rotating credentials: [docs/EMAIL.md](docs/EMAIL.md).
- The terms and the privacy policy (`/terms`, `/privacy`) are drafts. Have them checked before real companies sign up.

## Conventions

- Branches `feat/...`, `fix/...`; conventional commit messages; small commits.
- Secrets only through environment variables; the API validates them at startup and refuses to boot when they are missing or weak.
