# Deploying HRFlow

For whoever sets up the server. The first part is the **public demo**; the last part is what differs for real companies.
This guide names what a host must offer and does not choose one; a free set-up for the demo alone is in
[FREE-DEMO.md](FREE-DEMO.md).

## What has to run

| Service        | Version in the images             | What it does                                                                                 | Reachable from outside |
| -------------- | --------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------- |
| Web            | nginx 1.29                        | Serves the web app and passes `/api` on to the API                                           | Only through TLS       |
| API            | Node 24                           | Every request, and the background jobs                                                       | No                     |
| Migration step | Node 24, runs once and exits      | Brings the database up to date before the API starts                                         | No                     |
| PostgreSQL     | 17                                | All data                                                                                     | No                     |
| Redis          | 7, `noeviction`, append-only file | Job queues and rate limits                                                                   | No                     |
| TLS proxy      | any                               | https in front of the web service; passes on `Host` and adds `X-Forwarded-For`               | Yes                    |
| Mail (SMTP)    | any provider                      | Codes and invites. The demo accounts never get mail; a demo can do without (`MAIL_MODE=off`) | -                      |

Also needed: a domain name with https (browsers give neither the sign-in cookies nor the location to plain http), and a
**disk that survives restarts** for the API's `/data` folder (leave documents and profile pictures). Map pictures come
from a tile provider; OpenStreetMap's public servers are not meant for production traffic.

## Memory and disk

Measured with this setup and the demo data. "Peak" is after 20 PDF and Excel exports at the same moment.

| Part       | At rest | Peak   |
| ---------- | ------- | ------ |
| API        | 260 MB  | 510 MB |
| PostgreSQL | 60 MB   | 120 MB |
| Redis      | 6 MB    | 15 MB  |
| Web        | 10 MB   | 15 MB  |

- **To run**: 1 GB of memory is the least, 2 GB is comfortable. If each part has its own limit, give the API 768 MB or more.
- **To build the images**: 4 GB. A smaller server can run images that were built elsewhere.
- **Disk**: about 3.6 GB of images, most of it the migration image, plus the build cache; plan 15 GB. The demo's database
  is about 50 MB.

## Environment variables

Names only. `.env.production.example` explains each one; copy it to `.env.production` on the server, replace every
`CHANGE_ME`, and never commit the copy.

| Needed       | Names                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Database     | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`                                                         |
| Redis        | `REDIS_PASSWORD`                                                                                            |
| Signing in   | `JWT_ACCESS_SECRET`                                                                                         |
| Address      | `WEB_APP_URL`, `WEB_PORT`, `TRUST_PROXY_HOPS`                                                               |
| Mail         | `MAIL_MODE`, `SMTP_URL`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`                                              |
| **The demo** | `DEMO_MODE`                                                                                                 |
| Optional     | `MAIL_REPLY_TO`, `MAIL_SUPPORT_ADDRESS`, `MAIL_LOGO_URL`, `VITE_MAP_TILE_URL` (at build), `MAP_TILE_ORIGIN` |

Without the compose file, a host sets these for the API itself instead: `NODE_ENV`, `API_PORT`, `DATABASE_URL`,
`REDIS_URL`, `CORS_ALLOWED_ORIGINS`, `UPLOAD_DIR`, `JOBS_ENABLED`, and for the web container `API_UPSTREAM`. The migration
step needs `DATABASE_URL` only. `SEED_DEFAULT_PASSWORD` belongs to development: with it the
API refuses to start in production. The passwords written in this repository sign nobody in there either.

Easy to get wrong:

- `WEB_APP_URL` goes into every mail and is the only allowed origin. It must be https; the API refuses to start otherwise.
- `TRUST_PROXY_HOPS` is the number of proxies between browser and API: 2 is your TLS proxy and the web container. Too
  high, and rate limits can be dodged; too low, and everyone shares one limit.
- `VITE_MAP_TILE_URL` is built into the web files, so build again after changing it. `MAP_TILE_ORIGIN` must be the same host.

## The demo, step by step

Give the demo a server or at least a **database and a Redis of its own**, never ones that real companies use.

1. Get the code and create `.env.production` with `DEMO_MODE` turned on.
2. Build and start:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
   ```
3. Point the TLS proxy at the web service, `127.0.0.1` on `WEB_PORT` (8080 unless you change it).
4. Open `/api/health`: it answers 200 once the database does.
5. Open the sign-in page and press one of the three demo buttons.

An empty database is enough: the API creates the sample company after it starts, and the buttons appear once it is
complete (`/api/demo` says `ready`). Do not run `db:seed`; it makes accounts
that share one password. What visitors can and cannot do is in [DEMO.md](DEMO.md).

### Without Docker

| Step          | Command                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Install       | `pnpm install --frozen-lockfile` (Node 22 or newer, pnpm 12; `DATABASE_URL` must be set)                                                    |
| Build         | `pnpm build`                                                                                                                                |
| Migrate       | `pnpm --filter @hrflow/api db:deploy`                                                                                                       |
| Start the API | `pnpm --filter @hrflow/api start`                                                                                                           |
| Web files     | `apps/web/dist`: serve them with the rules in `docker/web/`: `/api` to the API, unknown addresses to `index.html`, and its security headers |

## Migrations

They are in `apps/api/prisma/migrations` and only go forward. The migration step runs before the API at every start and
skips what is already applied; if one fails, the API does not start. Run the step once per release, not once per server.

## Background jobs

They run **inside the API process**, so at least one API server must run all the time with `JOBS_ENABLED` on. A host that
puts the process to sleep when nobody visits also stops the jobs and the demo's reset; the demo catches up when it wakes.

| Job               | How often            | What it does                                                                         |
| ----------------- | -------------------- | ------------------------------------------------------------------------------------ |
| Demo reset        | Hourly, and at start | Puts the sample company's data back, ending today. Approved payroll is never touched |
| Check-in reminder | Every 5 minutes      | Reminds people who have not checked in at the start of the day                       |
| Leave reminders   | Hourly               | Reminds whoever decides about waiting requests                                       |
| Leave routing     | Hourly               | Approves requests that nobody can decide                                             |
| Monthly report    | Hourly check         | Tells those who may open reports that a month is ready                               |
| Mail              | At once              | Sends queued messages                                                                |

Several API servers are safe: each job runs once per company and period. They then need one shared disk for `UPLOAD_DIR`.

## Backups

The database and the uploaded files hold data. Redis holds only queues and counters. The demo rebuilds itself, so it
needs a backup only if companies also sign up on it.

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > hrflow.dump
docker run --rm -v hrflow-prod_uploads:/data:ro -v "$PWD":/backup alpine tar czf /backup/uploads.tgz -C /data .
```

Keep copies on another machine, and try a restore before you need one.

## Updating and going back

Before an update, take a backup and note the running commit (`git rev-parse HEAD`). Then `git pull` and the start command
from step 2.

If the new version is bad:

1. **No new migration in the release** (`git diff --stat OLD NEW -- apps/api/prisma/migrations` is empty): check out the old
   commit and run the start command again. The data stays.
2. **With a new migration**: migrations have no way back, so the old code needs the old database. This loses everything
   entered since the backup.
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production stop web api
   git checkout OLD
   docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
   docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error' < hrflow.dump
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
   ```
3. **The demo only**: starting over is quicker. Stop it, delete its own database volume, and start again; the sample
   company comes back by itself.

## Real companies

The same setup with `DEMO_MODE` off, and in addition: working mail before the first sign-up, a daily backup, a map tile
provider, and `/terms` and `/privacy` checked (they are drafts). Then create the company on the sign-up page.

## Known limits

- The migration image is much larger than the others (2.9 GB) because it contains the development tools. It runs once and exits.
- Nothing deletes old refresh tokens, used codes, abandoned sign-ups or audit entries yet. They are small, but plan a yearly clean-up.
- There is no monitoring or error reporting; `docker compose logs api` is where failures show.
