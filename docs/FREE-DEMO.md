# The public demo on free hosting

For whoever puts the demo online without paying: the web app on **Vercel**, the API and Redis on **Render**, the database
on **Neon**. Only for the demo: a free server sleeps, keeps no files and sends no mail. For real companies see
[DEPLOY.md](DEPLOY.md). Limits of the free plans are as their documentation stated them in December 2026.

Do the steps in this order; each needs something from the one before.

## 1. Neon: the database

1. Create a project: PostgreSQL **17**, region **AWS Europe (Frankfurt)**.
2. Open "Connect", turn **connection pooling off**, and copy the address. Its host has no `-pooler` in it. It is a
   password: it goes only into Render, as `DATABASE_URL`.

Leave the database empty. Never run `db:seed` or `db:reset` on it.

## 2. Render: Redis and the API

1. New **Key Value**: plan Free, region **Frankfurt**, maximum memory policy **noeviction**. Copy its _internal_ address.
2. New **Web Service** from this repository:

| Setting           | Value                              |
| ----------------- | ---------------------------------- |
| Language          | Node                               |
| Branch            | `main`                             |
| Region            | Frankfurt, as the other two        |
| Root directory    | empty                              |
| Instance type     | Free                               |
| Build command     | below                              |
| Start command     | `node apps/api/dist/fast-start.js` |
| Health check path | `/api/health`                      |

```bash
pnpm install --frozen-lockfile --prod=false --filter hrflow --filter @hrflow/api... && pnpm --filter @hrflow/api build && pnpm --filter @hrflow/api warm-up && pnpm --filter @hrflow/api db:deploy
```

The last part is `prisma migrate deploy`, the only command that ever changes the database's structure here. If it fails,
the build fails and the version before stays online.

3. Environment variables:

| Name                   | Value                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `NODE_ENV`             | `production`                                                                                     |
| `NODE_VERSION`         | `24`                                                                                             |
| `API_PORT`             | `10000`                                                                                          |
| `DATABASE_URL`         | Neon's address from step 1                                                                       |
| `REDIS_URL`            | The Key Value's internal address                                                                 |
| `JWT_ACCESS_SECRET`    | A new random value of 32 characters or more, e.g. from Render's "Generate"                       |
| `WEB_APP_URL`          | The web app's https address on Vercel, without a slash at the end                                |
| `CORS_ALLOWED_ORIGINS` | The same address                                                                                 |
| `TRUST_PROXY_HOPS`     | `10`: Vercel puts the visitor's address first in the list, and a high number reads the first one |
| `UPLOAD_DIR`           | `/tmp/uploads`                                                                                   |
| `JOBS_ENABLED`         | `true`                                                                                           |
| `DEMO_MODE`            | `true`                                                                                           |
| `MAIL_MODE`            | `off`                                                                                            |

Do not set `SEED_DEFAULT_PASSWORD`, `SMTP_URL` or `MAIL_FROM_*`. The Vercel address is not known yet: choose the project's
name now (`https://NAME.vercel.app`), and correct both variables after step 4 if it turned out different.

4. Deploy, and note the service's address, `https://….onrender.com`. Its `/api/health` answers at once; `/api/demo` says
   `"ready":true` a few minutes later, when the sample company is complete.

## 3. The one line to change

In [vercel.json](../vercel.json), under `rewrites`, replace `YOUR-RENDER-SERVICE` with the name in the address from step 2,
commit it and bring it to `main`. Nothing else in the repository holds the address.

## 4. Vercel: the web app

1. New project from this repository. Framework preset **Other**, root directory empty. The commands and the output folder
   come from `vercel.json`; leave them as they are. Node.js version **24.x**.
2. Environment variables:

| Name                           | Value                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`: uses the pnpm version this repository names                                               |
| `VITE_MAP_TILE_URL`            | Optional, another map provider. Its origin must then replace the one in `vercel.json`'s policy |

3. Deploy. If the address is not the one from step 2, correct `WEB_APP_URL` and `CORS_ALLOWED_ORIGINS` in Render.

## 5. Check it

Open the address. The wake-up screen may show for a while, then the sign-in page with three buttons and no "Create
company". Enter as each role, check in as an employee, and download a payslip as the owner.

## What to expect

- After 15 minutes without a visitor the server sleeps. The next visitor sees the wake-up screen until it answers.
- Right after waking, the data may be from the last visit for a moment, and then switches to today's in one step.
- Do not add a service that pings it to keep it awake: the database would never sleep either, and its free hours would run
  out before the month does.
- Use the main address. On Vercel's preview addresses the demo opens too, but a reload signs the visitor out.
- To start over: create a new, empty database in Neon, put its address in `DATABASE_URL`, and deploy again.
