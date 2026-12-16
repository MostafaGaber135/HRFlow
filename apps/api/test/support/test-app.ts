// Boots the real AppModule (real Postgres and Redis) with the production HTTP setup for integration tests.
// Rate limits use an in-memory store per app so suites start clean; companies created by a suite are removed after it.
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AUTH_COOKIE_NAMES,
  CSRF_HEADER_NAME,
  type PermissionKey,
  type RoleSummary,
  type Session,
  type SessionUser,
  type SignUpInput,
} from '@hrflow/shared';
import request from 'supertest';
import { MailTransport, type MailMessage } from '../../src/accounts/mail-transport.js';
import { PasswordMailQueue } from '../../src/accounts/password-mail.queue.js';
import { AppModule } from '../../src/app.module.js';
import { ENVIRONMENT, type Environment } from '../../src/config/environment.js';
import { PasswordHasher } from '../../src/auth/password-hasher.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { MemoryRateLimiterStore } from '../../src/security/memory-rate-limiter.store.js';
import { RATE_LIMITER_STORE } from '../../src/security/rate-limiter.js';
import { configureApp } from '../../src/security/configure-app.js';

export const TEST_PASSWORD = 'integration-test-password';

export interface TestApp {
  app: NestExpressApplication;
  http: ReturnType<typeof request>;
  prisma: PrismaService;
  environment: Environment;
  allowedOrigin: string;
  /** Every e-mail the app sent, oldest first; nothing reaches a mail server. */
  outbox: MailMessage[];
  trackCompany: (companyId: string) => void;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const outbox: MailMessage[] = [];
  const moduleRef = await Test.createTestingModule({ imports: [AppModule, DiscoveryModule] })
    .overrideProvider(RATE_LIMITER_STORE)
    .useValue(new MemoryRateLimiterStore())
    .overrideProvider(MailTransport)
    .useValue({
      verify: () => Promise.resolve(),
      send: (message: MailMessage) => {
        outbox.push(message);
        return Promise.resolve();
      },
    })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  const environment = app.get<Environment>(ENVIRONMENT);
  /** One trusted proxy hop lets each test act from its own client IP through X-Forwarded-For. */
  configureApp(app, { ...environment, TRUST_PROXY_HOPS: 1 });
  await app.init();
  app.get(PasswordMailQueue).startWorker();
  const prisma = app.get(PrismaService);
  const companies: string[] = [];
  return {
    app,
    http: request(app.getHttpServer()),
    prisma,
    environment,
    allowedOrigin: environment.CORS_ALLOWED_ORIGINS[0] ?? '',
    outbox,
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
  const response = await testApp.http
    .post('/api/auth/sign-up')
    .set('X-Forwarded-For', uniqueClientIp())
    .send(input)
    .expect(201);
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
