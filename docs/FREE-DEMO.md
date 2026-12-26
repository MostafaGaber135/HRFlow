# The public demo on Vercel, for free

For whoever puts the demo online. The web app and the API run in **one Vercel project** under one address; the database is
on **Neon**. No Redis, no other host, and nothing to install. Only for the demo: for real companies see
[DEPLOY.md](DEPLOY.md). Limits of the free plans are as their documentation stated them in December 2026.

Vercel's free plan (Hobby) is for personal, non-commercial use. Showing your work is fine; a demo that sells a product
needs their Pro plan.

## 1. Before you start

- The code is on the branch `main` on GitHub. Vercel puts `main` online, and nothing else.
- The Neon database is **empty**: PostgreSQL 17, AWS Europe (Frankfurt). Never run `db:seed` or `db:reset` on it.

## 2. Neon: copy two addresses

Open the project and press **Connect**. The window has a switch, **Connection pooling**. Copy the address twice:

| Switch  | How to recognise it             | Goes into               | Used for                               |
| ------- | ------------------------------- | ----------------------- | -------------------------------------- |
| **On**  | the host contains `-pooler`     | `DATABASE_URL`          | the running API                        |
| **Off** | the same host without `-pooler` | `DATABASE_URL_UNPOOLED` | migrations, while Vercel builds `main` |

Both contain the password: they are secret. Paste them only into Vercel.

## 3. Make two secret values

Run this **twice** on a computer with Node.js, once for `JWT_ACCESS_SECRET` and once for `CRON_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Each run prints one line. Use a different one for each, and keep them out of chats, e-mails and the repository.

## 4. Vercel: create the project

1. Sign in on vercel.com with GitHub, plan **Hobby**. Press **Add New… → Project** and **Import** this repository.
2. **Project Name**: choose it now; the address becomes `https://NAME.vercel.app`.
3. **Framework Preset**: leave what Vercel shows (`Services`, if it asks). **Root Directory**: leave the top folder. Do
   not change any build or output setting: `vercel.json` holds them, with the region (Frankfurt) and the daily reset.
4. Add **no** variables on this page: they might apply to previews as well. Press **Deploy**.

**This first build fails, and that is expected**: it has no database address yet, and nothing was changed anywhere.

## 5. Vercel: the variables

Open the project → **Environment Variables**. Add each one; for the environments select **Production only**, never Preview
or Development. For the four secret ones choose the type **Secret**.

| Name                           | Value                                                               | Secret  |
| ------------------------------ | ------------------------------------------------------------------- | ------- |
| `DATABASE_URL`                 | Neon's address **with** `-pooler`                                   | **yes** |
| `DATABASE_URL_UNPOOLED`        | Neon's address **without** `-pooler`                                | **yes** |
| `JWT_ACCESS_SECRET`            | the first value from step 3                                         | **yes** |
| `CRON_SECRET`                  | the second value from step 3                                        | **yes** |
| `NODE_ENV`                     | `production`                                                        | no      |
| `WEB_APP_URL`                  | `https://NAME.vercel.app`, your address, without a slash at the end | no      |
| `CORS_ALLOWED_ORIGINS`         | exactly the same address                                            | no      |
| `TRUST_PROXY_HOPS`             | `1`                                                                 | no      |
| `UPLOAD_DIR`                   | `/tmp/uploads`                                                      | no      |
| `DEMO_MODE`                    | `true`                                                              | no      |
| `JOBS_ENABLED`                 | `false`                                                             | no      |
| `MAIL_MODE`                    | `off`                                                               | no      |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`: uses the pnpm version this repository names                    | no      |

Leave out `REDIS_URL`, `SEED_DEFAULT_PASSWORD`, `SMTP_URL` and `MAIL_FROM_*`.

## 6. Vercel: put it online

1. **Deployments** → the failed one → **⋯** → **Redeploy**, without the build cache.
2. Wait for **Ready**. The log of the build says `All migrations have been successfully applied`.
3. The real address is on the project's overview. If it is not the one in `WEB_APP_URL` and `CORS_ALLOWED_ORIGINS`,
   correct both and redeploy.
4. Open the address. The first visit to the empty database creates the sample company; the three buttons appear by
   themselves when it is complete, usually within a minute.

## 7. Check the live site

1. `https://NAME.vercel.app/api/health` shows `"status":"ok"` and `"database":"up"`.
2. `https://NAME.vercel.app/api/demo` shows `"ready":true`, and the sign-in page has three buttons and no "Create company".
3. Enter as the owner and download a payslip as PDF and the attendance report as Excel.
4. Enter as an employee and check in.
5. `https://NAME.vercel.app/api/demo/reset` in the browser shows an error with `UNAUTHENTICATED`: strangers cannot reset it.

The next day, **Observability → Schedules → Cron Jobs → View Logs** shows the reset with the answer 200.

## Undo a bad deployment

1. Project overview → **Instant Rollback** → **Continue** → **Confirm Rollback**. It takes seconds. The free plan can go
   back to the one deployment before.
2. After that Vercel does **not** put new commits online by itself. Fix the mistake on `main`, wait until its build is
   ready, then press **Manage** on the overview and choose that deployment.

A rollback brings back code and variables, not the database: migrations stay. If the older code cannot work with them,
make a new, empty Neon database, put its two addresses in step 5's variables and redeploy. The demo fills it again.

## What protects the database

- Migrations run only when Vercel builds its **Production** environment (`apps/api/tools/vercel-build.ts`), and only as
  `migrate deploy`. If they fail, the version before stays online.
- The API refuses to start in a preview (`VERCEL_ENV`), whatever variables it was given. So a preview shows the web app, but
  its sign-in does not work.
- Branches of Dependabot are not built at all (`git.deploymentEnabled` in `vercel.json`).

## What to expect

- After a quiet time the first visitor sees the normal loading screen some seconds longer. If the server does not answer
  for a minute, a message says so, with a button to try again.
- The data is put back once a day, between 08:00 and 09:00 UTC, so visitors see each other's changes until then. Vercel
  does not repeat a run that failed; the next day's does the work. Before that hour the data ends the day before.
- Sign-in limits are counted in the memory of each running copy of the API, so they are approximate, and start again when
  it sleeps. No account here has a password anybody knows, and sign-up is closed.
- The free plan includes 4 hours of computing a month. When they are used up, Vercel can pause the project. Do not add a
  service that pings the site.
- Another map provider: `VITE_MAP_TILE_URL`, and its origin in the `Content-Security-Policy` of `vercel.json`.

## Plan B: two projects

Only if Vercel's Services, which are still in beta, do not work for you. The code stays the same; the settings move:

1. Move `services.api` from `vercel.json` to a new `apps/api/vercel.json`, without `root` and `entrypoint`, and with `git`,
   `regions` and `crons`. Move `services.web` to a new `apps/web/vercel.json`, without `root` and with `git`. Delete the
   `vercel.json` of the top folder.
2. In the web's `rewrites`, add this as the **first** entry, with the API project's address:
   `{ "source": "/api/(.*)", "destination": "https://API-NAME.vercel.app/api/$1" }`. Its headers must then not apply to
   `/api`: change their source `/(.*)` to `/((?!api/).*)`.
3. Make two projects from the repository, with the root directories `apps/api` and `apps/web`. The variables of step 5 belong
   to the API; the web needs only `ENABLE_EXPERIMENTAL_COREPACK`. `WEB_APP_URL` and `CORS_ALLOWED_ORIGINS` are the web's address.
4. Check the sign-in limit. Behind a second project the API may see one address for all visitors, who then share the 30
   sign-ins in 15 minutes.
