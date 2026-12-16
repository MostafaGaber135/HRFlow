// Environment of the seed scripts, checked before anything is written. They refuse to run in production.
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

export const TRANSACTION_TIMEOUT_MILLISECONDS = 120_000;
const MINIMUM_SEED_PASSWORD_LENGTH = 12;

const seedEnvironmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
  UPLOAD_DIR: z.string().min(1),
  SEED_DEFAULT_PASSWORD: z.string().min(MINIMUM_SEED_PASSWORD_LENGTH),
  SEED_CONTENT_LANGUAGE: z.enum(['ar', 'en']).default('ar'),
});

export function readSeedEnvironment() {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  const environment = seedEnvironmentSchema.parse(process.env);
  if (environment.NODE_ENV === 'production')
    throw new Error('Refusing to write demo data in production.');
  return environment;
}
