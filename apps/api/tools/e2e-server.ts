// `pnpm --filter @hrflow/api e2e:server`: the real API for the end-to-end tests, on its own port, with its own
// database (hrflow_e2e) and Redis index, both rebuilt on every start. Development data is never touched.
// With E2E_DEMO=true it is the public demo instead (docs/DEMO.md), on a third database that starts empty of people, and
// POST on the next port runs the hourly reset at once.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { config as loadDotenv } from 'dotenv';
import { Redis } from 'ioredis';
import pg from 'pg';

const IS_DEMO = process.env.E2E_DEMO === 'true';
const DATABASE_NAME = IS_DEMO ? 'hrflow_e2e_demo' : 'hrflow_e2e';
const REDIS_INDEX = IS_DEMO ? '/14' : '/15';
const KEY_PATTERN = 'hrflow:*';
const START_TIMEOUT_MS = 170_000;
const START_POLL_MS = 250;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** The development server's address with the test database's name. */
function e2eDatabaseUrl(): string {
  const url = new URL(required('DATABASE_URL'));
  url.pathname = `/${DATABASE_NAME}`;
  return url.href;
}

async function ensureDatabase(): Promise<void> {
  const client = new pg.Client({ connectionString: required('DATABASE_URL') });
  await client.connect();
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      DATABASE_NAME,
    ]);
    if (found.rowCount === 0) await client.query(`CREATE DATABASE ${DATABASE_NAME}`);
  } finally {
    await client.end();
  }
}

/** Rate limits and queues of earlier runs. */
async function clearRedis(url: string): Promise<void> {
  const redis = new Redis(url);
  const keys = await redis.keys(KEY_PATTERN);
  if (keys.length > 0) await redis.del(keys);
  await redis.quit();
}

function run(...args: string[]): void {
  execFileSync('pnpm', ['exec', ...args], { stdio: 'inherit', shell: true });
}

/** The demo's reset on request, from an application of its own beside the running server, as its job would run it. */
async function offerReset(port: number): Promise<void> {
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../src/app.module.js');
  const { DemoResetService } = await import('../src/demo/demo-reset.service.js');
  process.env.JOBS_ENABLED = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  createServer((_request, response) => {
    app
      .get(DemoResetService)
      .reset()
      .then(
        () => response.writeHead(204).end(),
        () => response.writeHead(500).end(),
      );
  }).listen(port, 'localhost');
}

/** main.js starts the server without waiting for it, and the sample company is created behind it. */
async function untilReady(port: number): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const answer = await fetch(`http://localhost:${String(port)}/api/demo`)
      .then((response) => response.json() as Promise<{ ready?: boolean }>)
      .catch(() => null);
    if (answer?.ready) return;
    await setTimeout(START_POLL_MS);
  }
  throw new Error('The demo company was not ready in time.');
}

async function main(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  if (process.env.NODE_ENV === 'production') throw new Error('Not for production.');
  await ensureDatabase();
  const redisUrl = new URL(required('REDIS_URL'));
  redisUrl.pathname = REDIS_INDEX;
  const webUrl = required('E2E_WEB_URL');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: e2eDatabaseUrl(),
    REDIS_URL: redisUrl.href,
    WEB_APP_URL: webUrl,
    // Always Mailpit, whatever .env says; the tests delete what this sender sent, and nothing else, from it.
    // The demo sends none, as on its free host.
    MAIL_MODE: IS_DEMO ? 'off' : 'mailpit',
    MAIL_FROM_ADDRESS: 'no-reply@e2e.test',
    MAIL_FROM_NAME: 'HRFlow',
    CORS_ALLOWED_ORIGINS: webUrl,
    UPLOAD_DIR: join(tmpdir(), 'hrflow-e2e-uploads'),
    JOBS_ENABLED: 'true',
    SEED_CONTENT_LANGUAGE: 'en',
    DEMO_MODE: String(IS_DEMO),
  });
  await clearRedis(redisUrl.href);
  run('prisma', 'migrate', 'deploy');
  if (!IS_DEMO) {
    run('tsx', 'prisma/seed.ts');
    run('tsx', 'prisma/refresh-demo.ts');
  }
  await import('../src/main.js');
  if (!IS_DEMO) return;
  const port = Number(required('API_PORT'));
  await untilReady(port);
  await offerReset(port + 1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
