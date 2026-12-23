# Deploying HRFlow

One server with Docker is enough: PostgreSQL, Redis, a one-time migration step, the API and the web app (nginx). Only
the web app listens, on `127.0.0.1:8080`. A TLS proxy of your choice (Caddy, nginx, a load balancer, Cloudflare
Tunnel) stands in front of it.

## First start

1. Copy `.env.production.example` to `.env.production` on the server and replace every `CHANGE_ME`.
2. Build and start:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
   ```
3. Point the TLS proxy at `127.0.0.1:8080`. It must pass on `Host` and add `X-Forwarded-For`.
4. Check `https://your-address/api/health`, then create the company on the sign-up page.

Do not run `db:seed` there: it creates sample accounts that share one password. To let visitors try the product, set up a
separate server as in [DEMO.md](DEMO.md).

## Settings that are easy to get wrong

| Setting                                 | Why it matters                                                                                                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TRUST_PROXY_HOPS`                      | Proxies between browser and API. 2 = your TLS proxy + the web container. Too high: rate limits can be dodged. Too low: everyone shares one limit.                |
| `WEB_APP_URL`                           | Goes into every mail and is the only allowed origin. Must be https; the API refuses to start otherwise.                                                          |
| `SMTP_URL`                              | Without working mail nobody can sign up: codes and invites go out by mail.                                                                                       |
| `VITE_MAP_TILE_URL` / `MAP_TILE_ORIGIN` | OpenStreetMap's public tile servers are not meant for production. The first is built into the web files (rebuild after changing it), the second into the policy. |

https is not optional: browsers give neither the sign-in cookies nor the location to a plain http page.

## Updating

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

The migration step runs first, and the API starts only if it succeeds. Back up before updating; migrations have no
automatic way back.

## Backups

Two things hold data: the database and the leave attachments. Redis holds only queues and rate-limit counters.

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > hrflow.dump
docker run --rm -v hrflow-prod_uploads:/data:ro -v "$PWD":/backup alpine tar czf /backup/uploads.tgz -C /data .
```

Try a restore on another machine before you need one.

## More than one API server

Jobs are safe to run on several servers (each runs once per company and period), or set `JOBS_ENABLED=false` on all
but one. Attachments and profile pictures are files in a Docker volume, so several servers need a shared disk for `UPLOAD_DIR`.

## Known limits

- The migration image is large (about 2.8 GB) because it contains the development tools. It runs once and exits.
- Nothing deletes old refresh tokens, used codes, abandoned sign-ups or audit entries yet. They are small, but plan a yearly clean-up.
- There is no monitoring or error reporting; `docker compose logs api` is where failures show.
