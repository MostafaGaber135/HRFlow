// Validates process.env once at startup and fails fast with a readable list of problems.
// Call loadEnvironment() in main.ts; inject the result through ENVIRONMENT, never read process.env elsewhere.
import { z } from 'zod';

const MINIMUM_SECRET_LENGTH = 32;
const MINIMUM_CRON_SECRET_LENGTH = 32;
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

const DEFAULT_MAILPIT_URL = 'smtp://localhost:1025';
const DEFAULT_MAIL_FROM_ADDRESS = 'no-reply@hrflow.local';
const DEFAULT_MAIL_FROM_NAME = 'HRFlow';
const DEFAULT_WEB_APP_URL = 'http://localhost:5173';
/** Their development defaults would send people to the wrong site in production. */
const REQUIRED_IN_PRODUCTION = ['WEB_APP_URL'] as const;
/** Real delivery needs all of these; the API names the missing ones and does not start. */
const REQUIRED_FOR_SMTP = ['SMTP_URL', 'MAIL_FROM_ADDRESS', 'MAIL_FROM_NAME'] as const;

const optionalEmail = z.union([z.literal('').transform(() => undefined), z.email()]).optional();

export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(DEFAULT_API_PORT),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Left out only by the public demo without jobs and mail (docs/FREE-DEMO.md); then each process counts by itself. */
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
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
  /** `mailpit` (default): every e-mail goes to Mailpit, nothing leaves the computer. `smtp`: real delivery.
   *  `off`: only with DEMO_MODE=true; no e-mail at all, and sign-up and "Forgot password?" are closed. */
  MAIL_MODE: z.enum(['mailpit', 'smtp', 'off']).default('mailpit'),
  /** Mailpit's SMTP address (docker-compose.yml); used only in mailpit mode. */
  MAILPIT_SMTP_URL: z.url({ protocol: /^smtps?$/ }).default(DEFAULT_MAILPIT_URL),
  /** The provider's SMTP address with its user and password; used only in smtp mode. Never logged. */
  SMTP_URL: z
    .union([z.literal('').transform(() => undefined), z.url({ protocol: /^smtps?$/ })])
    .optional(),
  MAIL_FROM_ADDRESS: z.email().default(DEFAULT_MAIL_FROM_ADDRESS),
  MAIL_FROM_NAME: z.string().trim().min(1).default(DEFAULT_MAIL_FROM_NAME),
  /** Where replies to e-mails go. Empty: no Reply-To header, and the footer asks people not to reply. */
  MAIL_REPLY_TO: optionalEmail,
  /** The help address in every footer ("Need help? Write to …"). Without it that line is left out. */
  MAIL_SUPPORT_ADDRESS: optionalEmail,
  /** Days an invite link works. The invite e-mail says so; sending a new invite starts the days again. */
  INVITE_TTL_DAYS: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_INVITE_TTL_DAYS)
    .default(DEFAULT_INVITE_TTL_DAYS),
  /** Address of the web app, used in e-mailed links. Never taken from a request's Host header. */
  WEB_APP_URL: z.url({ protocol: /^https?$/ }).default(DEFAULT_WEB_APP_URL),
  /**
   * Optional picture for the e-mail header: a public PNG (mail programs do not show SVG). Without it the header is
   * the logo mark drawn in HTML, which needs no picture and shows even when pictures are blocked.
   */
  MAIL_LOGO_URL: z
    .union([
      z.literal('').transform(() => undefined),
      z
        .url({ protocol: /^https?$/ })
        .refine((address) => /\.png$/i.test(new URL(address).pathname), {
          error: 'must be a .png picture',
        }),
    ])
    .optional(),
  /** Runs the background jobs in this process. Turn off on servers that should only answer requests. */
  JOBS_ENABLED: z.stringbool().default(true),
  /**
   * The public demo (docs/DEMO.md): one-click sign-in to the sample company, where strangers share the accounts, almost
   * nothing can be changed and the data is put back every hour. Never on a server with real companies.
   */
  DEMO_MODE: z.stringbool().default(false),
  /** What the host's timer sends to reset the demo; the route refuses everybody else. */
  CRON_SECRET: z.string().min(MINIMUM_CRON_SECRET_LENGTH).optional(),
  /** Set by Vercel itself. Only its Production environment may reach the database. */
  VERCEL_ENV: z.string().optional(),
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

/** People without their mail, or real delivery without a server or sender, would go unnoticed; it fails here instead. */
function mailProblemsOf(source: NodeJS.ProcessEnv, environment: Environment): string[] {
  if (environment.MAIL_MODE === 'off' && !environment.DEMO_MODE)
    return ['MAIL_MODE: off is only for the public demo (DEMO_MODE=true)'];
  if (environment.MAIL_MODE !== 'smtp') return [];
  return REQUIRED_FOR_SMTP.filter((name) => !source[name]?.trim()).map(
    (name) => `${name}: required when MAIL_MODE=smtp`,
  );
}

/** Redis carries the jobs, the mail queue and the shared sign-in limits. Only a demo without the first two may do without. */
function redisProblemsOf(environment: Environment): string[] {
  if (environment.REDIS_URL) return [];
  const isSmallDemo =
    environment.DEMO_MODE && !environment.JOBS_ENABLED && environment.MAIL_MODE === 'off';
  if (!isSmallDemo)
    return [
      'REDIS_URL: required, except with DEMO_MODE=true, JOBS_ENABLED=false and MAIL_MODE=off together',
    ];
  return environment.CRON_SECRET
    ? []
    : ['CRON_SECRET: required without Redis, because only the host can start the daily reset'];
}

/** A preview is built from any branch, so it must not run against the demo's data, whatever variables it was given. */
function vercelProblemsOf({ VERCEL_ENV }: Environment): string[] {
  return VERCEL_ENV === undefined || VERCEL_ENV === 'production'
    ? []
    : [`VERCEL_ENV: the API runs only in Vercel's Production environment, not in ${VERCEL_ENV}`];
}

/** For the parts that cannot work without Redis. */
export function redisUrlOf({ REDIS_URL }: Pick<Environment, 'REDIS_URL'>): string {
  if (!REDIS_URL) throw new Error('REDIS_URL is not set');
  return REDIS_URL;
}

/** What development allows and production must not. Names the variables, never their values. */
function assertProductionReady(source: NodeJS.ProcessEnv, environment: Environment): void {
  const problems = REQUIRED_IN_PRODUCTION.filter((name) => !source[name]).map(
    (name) => `${name}: required`,
  );
  if (environment.MAIL_MODE === 'mailpit')
    problems.push('MAIL_MODE: must be smtp, or no e-mail reaches anyone');
  if (environment.MAIL_LOGO_URL && !isSafeAddress(environment.MAIL_LOGO_URL))
    problems.push('MAIL_LOGO_URL: must use https');
  if (environment.JWT_ACCESS_SECRET.includes(SAMPLE_SECRET_MARK))
    problems.push('JWT_ACCESS_SECRET: still the sample value');
  if (source.SEED_DEFAULT_PASSWORD)
    problems.push('SEED_DEFAULT_PASSWORD: belongs to development, remove it');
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
  const hostProblems = [...vercelProblemsOf(result.data), ...redisProblemsOf(result.data)];
  if (hostProblems.length > 0)
    throw new Error(`Invalid environment configuration:\n  - ${hostProblems.join('\n  - ')}`);
  const mailProblems = mailProblemsOf(source, result.data);
  if (mailProblems.length > 0)
    throw new Error(`Invalid mail configuration:\n  - ${mailProblems.join('\n  - ')}`);
  if (result.data.NODE_ENV === 'production') assertProductionReady(source, result.data);
  return result.data;
}
