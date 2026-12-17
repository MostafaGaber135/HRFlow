// Validates process.env once at startup and fails fast with a readable list of problems.
// Call loadEnvironment() in main.ts; inject the result through ENVIRONMENT, never read process.env elsewhere.
import { z } from 'zod';

const MINIMUM_SECRET_LENGTH = 32;
const DEFAULT_API_PORT = 3000;
const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 900;
const DEFAULT_REFRESH_TOKEN_TTL_DAYS = 7;
const DEFAULT_TRUST_PROXY_HOPS = 0;
const DEFAULT_INVITE_TTL_DAYS = 3;
const MAX_INVITE_TTL_DAYS = 30;

export const ENVIRONMENT = Symbol('ENVIRONMENT');

const commaSeparatedUrls = z
  .string()
  .min(1)
  .transform((value) => value.split(',').map((origin) => origin.trim()))
  .pipe(z.array(z.url()));

/** Marks the values of .env.example that everyone can read. */
const SAMPLE_SECRET_MARK = 'CHANGE_ME';

const DEFAULT_SMTP_URL = 'smtp://localhost:1025';
const DEFAULT_MAIL_FROM = 'HRFlow <no-reply@hrflow.local>';
const DEFAULT_WEB_APP_URL = 'http://localhost:5173';
/** Their development defaults would lose mail or send people to the wrong site in production. */
const REQUIRED_IN_PRODUCTION = ['SMTP_URL', 'MAIL_FROM', 'WEB_APP_URL'] as const;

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
  /** Mail server for invites and password resets. The default is Mailpit from docker-compose.yml. */
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).default(DEFAULT_SMTP_URL),
  MAIL_FROM: z.string().min(1).default(DEFAULT_MAIL_FROM),
  /** Where replies and questions go. Without it the messages point to the company admin. */
  MAIL_SUPPORT_ADDRESS: z.union([z.literal('').transform(() => undefined), z.email()]).optional(),
  /** Days an invite link works. The invite e-mail says so; sending a new invite starts the days again. */
  INVITE_TTL_DAYS: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_INVITE_TTL_DAYS)
    .default(DEFAULT_INVITE_TTL_DAYS),
  /** Address of the web app, used in e-mailed links. Never taken from a request's Host header. */
  WEB_APP_URL: z.url({ protocol: /^https?$/ }).default(DEFAULT_WEB_APP_URL),
  /** Runs the background jobs in this process. Turn off on servers that should only answer requests. */
  JOBS_ENABLED: z.stringbool().default(true),
  /** Reverse proxies in front of the API; client IPs for rate limits are read through this many hops. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(DEFAULT_TRUST_PROXY_HOPS),
});

export type Environment = z.infer<typeof environmentSchema>;

function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
}

/** Sign-in cookies and e-mailed links need https; a production build tried out on one's own computer does not. */
function isSafeAddress(address: string): boolean {
  const { protocol, hostname } = new URL(address);
  return protocol === 'https:' || hostname === 'localhost';
}

/** What development allows and production must not. Names the variables, never their values. */
function assertProductionReady(source: NodeJS.ProcessEnv, environment: Environment): void {
  const problems = REQUIRED_IN_PRODUCTION.filter((name) => !source[name]).map(
    (name) => `${name}: required`,
  );
  if (environment.JWT_ACCESS_SECRET.includes(SAMPLE_SECRET_MARK))
    problems.push('JWT_ACCESS_SECRET: still the sample value');
  if (!isSafeAddress(environment.WEB_APP_URL)) problems.push('WEB_APP_URL: must use https');
  if (!environment.CORS_ALLOWED_ORIGINS.every(isSafeAddress))
    problems.push('CORS_ALLOWED_ORIGINS: must use https');
  if (problems.length > 0)
    throw new Error(
      `Invalid environment configuration for production:\n  - ${problems.join('\n  - ')}`,
    );
}

export function loadEnvironment(source: NodeJS.ProcessEnv = process.env): Environment {
  const result = environmentSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${describeIssues(result.error)}`);
  }
  if (result.data.NODE_ENV === 'production') assertProductionReady(source, result.data);
  return result.data;
}
