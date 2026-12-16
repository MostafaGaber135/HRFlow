// Validates process.env once at startup and fails fast with a readable list of problems.
// Call loadEnvironment() in main.ts; inject the result through ENVIRONMENT, never read process.env elsewhere.
import { z } from 'zod';

const MINIMUM_SECRET_LENGTH = 32;
const DEFAULT_API_PORT = 3000;
const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 900;
const DEFAULT_REFRESH_TOKEN_TTL_DAYS = 7;
const DEFAULT_TRUST_PROXY_HOPS = 0;

export const ENVIRONMENT = Symbol('ENVIRONMENT');

const commaSeparatedUrls = z
  .string()
  .min(1)
  .transform((value) => value.split(',').map((origin) => origin.trim()))
  .pipe(z.array(z.url()));

export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(DEFAULT_API_PORT),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_ACCESS_SECRET: z.string().min(MINIMUM_SECRET_LENGTH),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_ACCESS_TOKEN_TTL_SECONDS),
  REFRESH_TOKEN_TTL_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_REFRESH_TOKEN_TTL_DAYS),
  CORS_ALLOWED_ORIGINS: commaSeparatedUrls,
  UPLOAD_DIR: z.string().min(1),
  /** Runs the background jobs in this process. Turn off on servers that should only answer requests. */
  JOBS_ENABLED: z.stringbool().default(true),
  /** Reverse proxies in front of the API; client IPs for rate limits are read through this many hops. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(DEFAULT_TRUST_PROXY_HOPS),
});

export type Environment = z.infer<typeof environmentSchema>;

function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
}

export function loadEnvironment(source: NodeJS.ProcessEnv = process.env): Environment {
  const result = environmentSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${describeIssues(result.error)}`);
  }
  return result.data;
}
