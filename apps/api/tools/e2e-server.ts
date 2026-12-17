// `pnpm --filter @hrflow/api e2e:server`: the real API for the end-to-end tests, on its own port, with its own
// database (hrflow_e2e) and Redis index, both rebuilt on every start. Development data is never touched.
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { Redis } from 'ioredis';
import pg from 'pg';

const DATABASE_NAME = 'hrflow_e2e';
const REDIS_INDEX = '/15';
const KEY_PATTERN = 'hrflow:*';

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
    MAIL_MODE: 'mailpit',
    MAIL_FROM_ADDRESS: 'no-reply@e2e.test',
    MAIL_FROM_NAME: 'HRFlow',
    CORS_ALLOWED_ORIGINS: webUrl,
    UPLOAD_DIR: join(tmpdir(), 'hrflow-e2e-uploads'),
    JOBS_ENABLED: 'true',
    SEED_CONTENT_LANGUAGE: 'en',
  });
  await clearRedis(redisUrl.href);
  run('prisma', 'migrate', 'deploy');
  run('tsx', 'prisma/seed.ts');
  run('tsx', 'prisma/refresh-demo.ts');
  await import('../src/main.js');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
