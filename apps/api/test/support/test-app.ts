// Boots the real AppModule (real Postgres and Redis) with the production HTTP setup for integration tests.
// Rate limits use an in-memory store per app so suites start clean; companies created by a suite are removed after it.
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AUTH_COOKIE_NAMES,
  CSRF_HEADER_NAME,
  type OtpChallenge,
  type PermissionKey,
  type RoleSummary,
  type Session,
  type SessionUser,
  type SignUpInput,
  STEP_UP_ACTIONS,
} from '@hrflow/shared';
import request from 'supertest';
import { expect, vi } from 'vitest';
import { MailTransport, type MailMessage } from '../../src/mail/mail-transport.js';
import { MailQueue } from '../../src/mail/mail.queue.js';
import { AppModule } from '../../src/app.module.js';
import { ENVIRONMENT, loadEnvironment, type Environment } from '../../src/config/environment.js';
import { PasswordHasher } from '../../src/auth/password-hasher.js';
import { otpThrottleKeys } from '../../src/otp/otp.service.js';
import { DEMO_EMAIL_DOMAIN } from '../../src/demo/demo-policy.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { MemoryRateLimiterStore } from '../../src/security/memory-rate-limiter.store.js';
import { RATE_LIMITER_STORE } from '../../src/security/rate-limiter.js';
import { configureApp } from '../../src/security/configure-app.js';

export const TEST_PASSWORD = 'Integration-test-passw0rd';

const OTP_PURPOSES = [
  'sign_up',
  'verify_email',
  'password_reset',
  'email_change',
  'step_up',
] as const;

export interface TestApp {
  app: NestExpressApplication;
  http: ReturnType<typeof request>;
  prisma: PrismaService;
  environment: Environment;
  allowedOrigin: string;
  /** Every e-mail the app sent, oldest first; nothing reaches a mail server. */
  outbox: MailMessage[];
  /** Sending to these addresses fails, as a mail server that refuses them would. */
  failingAddresses: Set<string>;
  /** As if the minute between two codes for this address had passed. */
  skipResendWait: (email: string) => Promise<void>;
  trackCompany: (companyId: string) => void;
  close: () => Promise<void>;
}

/** Keeps every message in `outbox`; addresses in `failing` are refused, as a mail server might. */
function fakeTransport(outbox: MailMessage[], failing: Set<string>) {
  return {
    verify: () => Promise.resolve(),
    send: (message: MailMessage) => {
      if (failing.has(message.to))
        return Promise.reject(new Error(`550 <${message.to}>: Recipient address rejected`));
      outbox.push(message);
      return Promise.resolve('sent');
    },
  };
}

export interface TestAppOptions {
  /** Settings that differ from .env, such as DEMO_MODE. */
  environment?: Partial<Environment>;
  /** The part after the @ of the public demo's accounts, so no test touches the developer's own sample company. */
  demoDomain?: string;
}

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const outbox: MailMessage[] = [];
  const failingAddresses = new Set<string>();
  const limits = new MemoryRateLimiterStore();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule, DiscoveryModule] })
    .overrideProvider(RATE_LIMITER_STORE)
    .useValue(limits)
    .overrideProvider(MailTransport)
    .useValue(fakeTransport(outbox, failingAddresses))
    .overrideProvider(ENVIRONMENT)
    .useValue({ ...loadEnvironment(), ...options.environment })
    .overrideProvider(DEMO_EMAIL_DOMAIN)
    .useValue(options.demoDomain ?? 'demo.integration.test')
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  const environment = app.get<Environment>(ENVIRONMENT);
  /** One trusted proxy hop lets each test act from its own client IP through X-Forwarded-For. */
  configureApp(app, { ...environment, TRUST_PROXY_HOPS: 1 });
  await app.init();
  if (environment.REDIS_URL) app.get(MailQueue).startWorker();
  const prisma = app.get(PrismaService);
  const companies: string[] = [];
  return {
    app,
    http: request(app.getHttpServer()),
    prisma,
    environment,
    allowedOrigin: environment.CORS_ALLOWED_ORIGINS[0] ?? '',
    outbox,
    failingAddresses,
    skipResendWait: async (email) => {
      for (const purpose of OTP_PURPOSES)
        await limits.reset(otpThrottleKeys.resend(purpose, email));
      for (const action of STEP_UP_ACTIONS)
        await limits.reset(otpThrottleKeys.resend('step_up', email, action));
    },
    trackCompany: (companyId) => companies.push(companyId),
    close: async () => {
      await prisma.company.deleteMany({ where: { id: { in: companies } } });
      await app.close();
    },
  };
}

const IP_OCTET_RANGE = 250;

/** A random documentation-range address (198.18.0.0/15) for tests that must not share rate-limit buckets. */
export function uniqueClientIp(): string {
  const octet = () => String(1 + Math.floor(Math.random() * IP_OCTET_RANGE));
  return `198.18.${octet()}.${octet()}`;
}

export function uniqueEmail(label: string): string {
  return `${label}.${crypto.randomUUID()}@integration.test`;
}

export function signUpInput(overrides: Partial<SignUpInput> = {}): SignUpInput {
  return {
    companyName: 'Integration Co',
    fullName: 'Integration Admin',
    email: uniqueEmail('admin'),
    password: TEST_PASSWORD,
    teamSize: '1-10',
    acceptTerms: true,
    locale: 'en',
    ...overrides,
  };
}

const MAIL_WAIT = { timeout: 5_000, interval: 20 };
const CODE_LINE = /^\d{6}$/m;

export const codesSentTo = ({ outbox }: TestApp, email: string): string[] =>
  outbox
    .filter((mail) => mail.to === email)
    .flatMap((mail) => CODE_LINE.exec(mail.text)?.[0] ?? []);

/** Waits for the nth code mailed to an address. */
export async function codeFor(testApp: TestApp, email: string, nth = 1): Promise<string> {
  await vi.waitFor(() => {
    expect(codesSentTo(testApp, email).length).toBeGreaterThanOrEqual(nth);
  }, MAIL_WAIT);
  return codesSentTo(testApp, email)[nth - 1] ?? '';
}

/** Waits for a mail whose text or subject matches. */
export async function mailTo(
  testApp: TestApp,
  email: string,
  pattern: RegExp,
): Promise<MailMessage> {
  return vi.waitFor(() => {
    const mail = testApp.outbox.find(
      ({ to, subject, text }) => to === email && pattern.test(`${subject}\n${text}`),
    );
    if (!mail) throw new Error(`No mail to ${email} matches ${String(pattern)}`);
    return mail;
  }, MAIL_WAIT);
}

/** Parses Set-Cookie headers into name -> { value, attributes }. */
export function cookiesOf(
  response: request.Response,
): Map<string, { value: string; attributes: string }> {
  const header = response.headers['set-cookie'] as unknown as string[] | undefined;
  const cookies = new Map<string, { value: string; attributes: string }>();
  for (const line of header ?? []) {
    const [pair = '', ...attributes] = line.split(';');
    const [name = '', ...value] = pair.split('=');
    cookies.set(name.trim(), { value: value.join('='), attributes: attributes.join(';').trim() });
  }
  return cookies;
}

export interface SignedInCompany {
  session: Session;
  email: string;
  refreshToken: string;
  csrfToken: string;
}

export async function signUpCompany(
  testApp: TestApp,
  overrides: Partial<SignUpInput> = {},
): Promise<SignedInCompany> {
  const input = signUpInput(overrides);
  const ip = uniqueClientIp();
  const started = await testApp.http
    .post('/api/auth/sign-up')
    .set('X-Forwarded-For', ip)
    .send(input)
    .expect(202);
  const { challengeId } = started.body as OtpChallenge;
  const response = await testApp.http
    .post('/api/auth/verify-email')
    .set('X-Forwarded-For', ip)
    .send({ challengeId, code: await codeFor(testApp, input.email) })
    .expect(200);
  const session = response.body as Session;
  testApp.trackCompany(session.user.company.id);
  const cookies = cookiesOf(response);
  return {
    session,
    email: input.email,
    refreshToken: cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '',
    csrfToken: cookies.get(AUTH_COOKIE_NAMES.csrfToken)?.value ?? '',
  };
}

/** Sends the refresh cookie and the matching CSRF cookie + header, as the web app does. */
export function withRefreshCookies(
  test: request.Test,
  refreshToken: string,
  csrfToken: string,
): request.Test {
  return test
    .set('Cookie', [
      `${AUTH_COOKIE_NAMES.refreshToken}=${refreshToken}`,
      `${AUTH_COOKIE_NAMES.csrfToken}=${csrfToken}`,
    ])
    .set(CSRF_HEADER_NAME, csrfToken);
}

/** Adds a user with the given system role to a company and signs them in; returns their access token. */
export async function signInAs(
  testApp: TestApp,
  company: SignedInCompany,
  roleKey: 'employee' | 'manager' | 'admin',
): Promise<string> {
  const companyId = company.session.user.company.id;
  const role = await testApp.prisma.role.findFirstOrThrow({ where: { companyId, key: roleKey } });
  const email = uniqueEmail(roleKey);
  await testApp.prisma.user.create({
    data: {
      companyId,
      email,
      passwordHash: await testApp.app.get(PasswordHasher).hash(TEST_PASSWORD),
      nameAr: roleKey,
      nameEn: roleKey,
      roleId: role.id,
      joinedOn: new Date('2026-01-01T00:00:00Z'),
      emailVerifiedAt: new Date(),
    },
  });
  const response = await testApp.http
    .post('/api/auth/sign-in')
    .set('X-Forwarded-For', uniqueClientIp())
    .send({ email, password: TEST_PASSWORD, remember: false })
    .expect(200);
  return (response.body as Session).accessToken;
}

export interface SignedInPerson {
  token: string;
  id: string;
}

export function adminOf(company: SignedInCompany): SignedInPerson {
  return { token: company.session.accessToken, id: company.session.user.id };
}

/** signInAs plus the new person's id. */
export async function addPerson(
  testApp: TestApp,
  company: SignedInCompany,
  roleKey: 'employee' | 'manager' | 'admin',
): Promise<SignedInPerson> {
  const token = await signInAs(testApp, company, roleKey);
  const me = await testApp.http.get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  return { token, id: (me.body as SessionUser).id };
}

/** Replaces the permissions of one system role, as the roles screen does. */
export async function setRolePermissions(
  testApp: TestApp,
  company: SignedInCompany,
  roleKey: 'employee' | 'manager',
  permissions: PermissionKey[],
): Promise<void> {
  const token = { Authorization: `Bearer ${company.session.accessToken}` };
  const roles = (await testApp.http.get('/api/roles').set(token).expect(200)).body as RoleSummary[];
  const roleId = roles.find((role) => role.key === roleKey)?.id;
  await testApp.http
    .put('/api/roles/permissions')
    .set(token)
    .send({ roles: [{ roleId, permissions }] })
    .expect(200);
}

const BACKDATED = '400 days';

/** Attendance counts from the day a company and its people were added (docs/ATTENDANCE.md), so a test about earlier
 *  days makes everyone in the company so far that much older; hire dates stay. */
export async function backdateCompany(testApp: TestApp, company: SignedInCompany): Promise<void> {
  const id = company.session.user.company.id;
  await testApp.prisma.$executeRaw`
    UPDATE "User" SET "createdAt" = "createdAt" - ${BACKDATED}::interval WHERE "companyId" = ${id}::uuid`;
  await testApp.prisma.$executeRaw`
    UPDATE "Company" SET "createdAt" = "createdAt" - ${BACKDATED}::interval WHERE "id" = ${id}::uuid`;
}
