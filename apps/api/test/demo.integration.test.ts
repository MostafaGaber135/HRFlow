// The public demo on a company of its own (another e-mail domain than the developer's sample company): the way in,
// what stays closed, what is never kept about a visitor, and the reset, which must not touch any other company.
import type { Type } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import {
  AUTH_COOKIE_NAMES,
  type ActiveSessionList,
  type DemoRole,
  type LeaveRequestDetail,
  type LeaveRequestList,
  type PayrollRunList,
  type PendingApprovals,
  type Session,
} from '@hrflow/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC } from '../src/auth/public.decorator.js';
import { PasswordHasher } from '../src/auth/password-hasher.js';
import { Clock } from '../src/common/clock.js';
import { EMPLOYEES, LEAVE_REQUESTS } from '../src/demo/data/sample-data.js';
import * as payrollStep from '../src/demo/data/payroll-step.js';
import { inLanguage } from '../src/demo/demo-text.js';
import { DEMO_DATA_LOCK, DEMO_DEVICE } from '../src/demo/demo-policy.js';
import { DemoResetService } from '../src/demo/demo-reset.service.js';
import { DEMO_SIGN_IN_RULE } from '../src/demo/demo-sign-in.service.js';
import {
  cookiesOf,
  createTestApp,
  signUpCompany,
  TEST_PASSWORD,
  uniqueClientIp,
  withRefreshCookies,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';
import { pdfText } from './support/pdf-text.js';
import { unzip } from './support/unzip.js';

const DOMAIN = `${crypto.randomUUID()}.demo.test`;
const OWNER = `hoda.fathy@${DOMAIN}`;
const PDF = Buffer.from('%PDF-1.7\n');
/** What a visitor may do besides reading; everything else must be refused. */
const OPEN_ROUTES = [
  'AttendanceController.checkIn',
  'AttendanceController.checkOut',
  'LeaveApprovalsController.approve',
  'LeaveApprovalsController.reject',
  'LeaveRequestsController.create',
  'LeaveRequestsController.submit',
];

/** Late on the latest Wednesday morning in Cairo: a working day, and never after the real clock. */
function lastWednesday(): Date {
  const day = new Date();
  day.setUTCHours(9, 0, 0, 0);
  while (day.getUTCDay() !== 3 || day.getTime() > Date.now()) day.setUTCDate(day.getUTCDate() - 1);
  return day;
}

let testApp: TestApp;
let demoId: string;
let other: SignedInCompany;

const reset = () => testApp.app.get(DemoResetService).reset();

interface Visitor {
  session: Session;
  auth: { Authorization: string };
  refreshToken: string;
  csrfToken: string;
}

async function visit(role: DemoRole): Promise<Visitor> {
  const response = await testApp.http
    .post('/api/demo/sign-in')
    .set('X-Forwarded-For', uniqueClientIp())
    .set('User-Agent', 'Secret Browser 1.0')
    .send({ role })
    .expect(200);
  const session = response.body as Session;
  const cookies = cookiesOf(response);
  return {
    session,
    auth: { Authorization: `Bearer ${session.accessToken}` },
    refreshToken: cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '',
    csrfToken: cookies.get(AUTH_COOKIE_NAMES.csrfToken)?.value ?? '',
  };
}

beforeAll(async () => {
  testApp = await createTestApp({ environment: { DEMO_MODE: true }, demoDomain: DOMAIN });
  vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(lastWednesday());
  demoId = await reset();
  testApp.trackCompany(demoId);
  other = await signUpCompany(testApp, { companyName: 'Not a demo' });
}, 60_000);

afterAll(async () => {
  await testApp.close();
});

afterEach(() => {
  testApp.environment.DEMO_MODE = true;
});

describe('9d-C6 the way into the demo', () => {
  it('does not exist while the demo is off', async () => {
    testApp.environment.DEMO_MODE = false;
    await testApp.http.get('/api/demo').expect(200, { enabled: false });
    await testApp.http.post('/api/demo/sign-in').send({ role: 'owner' }).expect(404);
  });

  it('opens the sample company as its owner, a manager or an employee', async () => {
    await testApp.http
      .get('/api/demo')
      .expect(200, { enabled: true, ready: true, accountMail: true });
    for (const [role, key] of [
      ['owner', 'admin'],
      ['manager', 'manager'],
      ['employee', 'employee'],
    ] as const) {
      const { user } = (await visit(role)).session;
      expect(user).toMatchObject({ role: { key }, demo: true, company: { id: demoId } });
    }
    expect(other.session.user).not.toHaveProperty('demo');
  });

  it('gives each visitor an employee who can still check in, then anybody', async () => {
    const seen = new Set<string>();
    for (;;) {
      const visitor = await visit('employee');
      const day = await testApp.http.get('/api/attendance/today').set(visitor.auth).expect(200);
      if ((day.body as { record: { checkInAt: string | null } | null }).record?.checkInAt) break;
      expect(seen.has(visitor.session.user.id)).toBe(false);
      seen.add(visitor.session.user.id);
      await testApp.http
        .post('/api/attendance/check-in')
        .set(visitor.auth)
        .send({ confirmDayOff: true })
        .expect(200);
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('is limited per address', async () => {
    const ip = uniqueClientIp();
    const attempt = () =>
      testApp.http.post('/api/demo/sign-in').set('X-Forwarded-For', ip).send({ role: 'owner' });
    for (let count = 0; count < DEMO_SIGN_IN_RULE.limit; count += 1) await attempt().expect(200);
    const refused = await attempt().expect(429);
    expect(refused.body).toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('is the only one: no password, reset code or link opens a shared account', async () => {
    await testApp.prisma.user.update({
      where: { email: OWNER },
      data: { passwordHash: await testApp.app.get(PasswordHasher).hash(TEST_PASSWORD) },
    });
    const signIn = await testApp.http
      .post('/api/auth/sign-in')
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ email: OWNER, password: TEST_PASSWORD, remember: false })
      .expect(401);
    expect(signIn.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    const mails = testApp.outbox.length;
    const forgot = await testApp.http
      .post('/api/auth/password/forgot')
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ email: OWNER, locale: 'en' });
    expect(forgot.status).toBeLessThan(300);
    expect(forgot.body).toHaveProperty('challengeId');
    const codes = await testApp.prisma.otpChallenge.findMany({ where: { email: OWNER } });
    expect(codes.every((code) => code.userId === null)).toBe(true);
    expect(testApp.outbox.slice(mails).filter((mail) => mail.to === OWNER)).toEqual([]);
  });
});

describe('9d-C6 what a visitor may change', () => {
  /** Every route that writes, found in the running app, so a new one is covered the day it is added. */
  function writingRoutes() {
    const reflector = testApp.app.get(Reflector);
    const scanner = new MetadataScanner();
    const METHODS = ['get', 'post', 'put', 'delete', 'patch'] as const;
    return testApp.app
      .get(DiscoveryService)
      .getControllers()
      .flatMap((wrapper) => {
        const prototype = Object.getPrototypeOf(wrapper.instance) as Record<string, unknown>;
        const type = wrapper.metatype as Type;
        const base = Reflect.getMetadata('path', type) as string;
        return scanner.getAllMethodNames(prototype).flatMap((name) => {
          const handler = prototype[name];
          if (typeof handler !== 'function' || !Reflect.hasMetadata('path', handler)) return [];
          const method = METHODS[Reflect.getMetadata('method', handler) as number];
          if (!method || method === 'get') return [];
          if (reflector.getAllAndOverride<unknown>(IS_PUBLIC, [handler, type])) return [];
          const path = `/api/${base}/${Reflect.getMetadata('path', handler) as string}`;
          return [{ name: `${wrapper.name}.${name}`, method, path }];
        });
      });
  }

  it('refuses every writing route that is not on the list, for the owner too', async () => {
    const { auth } = await visit('owner');
    const routes = writingRoutes();
    expect(routes.length).toBeGreaterThan(35);
    expect(routes.map(({ name }) => name)).toEqual(expect.arrayContaining(OPEN_ROUTES));
    for (const { name, method, path } of routes.filter(
      (route) => !OPEN_ROUTES.includes(route.name),
    )) {
      const address = path.replace(/:\w+/g, crypto.randomUUID()).replace(/\/+/g, '/');
      const answer = await testApp.http[method](address).set(auth).send({});
      expect([name, answer.status, (answer.body as { code: string }).code]).toEqual([
        ...[name, 403, 'DEMO_READ_ONLY'],
      ]);
    }
  });

  it('takes a leave request but never its words, a draft or a file', async () => {
    await reset();
    const { auth } = await visit('employee');
    const day = lastWednesday();
    day.setUTCDate(day.getUTCDate() + 40 * 7);
    const date = day.toISOString().slice(0, 10);
    const form = {
      type: 'annual',
      from: date,
      to: date,
      reason: 'Call me on 0100',
      intent: 'submit',
    };
    const send = (fields: object) =>
      testApp.http.post('/api/leave/requests').set(auth).send(fields);
    await send({ ...form, intent: 'draft' }).expect(403);
    await testApp.http
      .post('/api/leave/requests')
      .set(auth)
      .field(form)
      .attach('attachment', PDF, { filename: 'me.pdf', contentType: 'application/pdf' })
      .expect(403);
    const created = (await send(form).set('Accept-Language', 'en').expect(201))
      .body as LeaveRequestDetail;
    expect(created.reason).toBe('Demo request');
    const manager = await visit('manager');
    const rejected = await testApp.http
      .post(`/api/leave/approvals/${created.id}/reject`)
      .set((await visit('owner')).auth)
      .set('Accept-Language', 'ar')
      .send({ comment: 'Something rude' })
      .expect(200);
    expect(rejected.text).not.toContain('Something rude');
    expect(rejected.text).toContain('طلب تجريبي');
    expect(manager.session.user.demo).toBe(true);
    const words = await testApp.prisma.requestComment.findMany({
      where: { requestId: created.id },
    });
    expect(words.map((comment) => comment.body)).toEqual(['طلب تجريبي']);
  });

  it('answers the sample texts in the language on screen', async () => {
    const { auth } = await visit('manager');
    const reasons = async (language: string) => {
      const answer = await testApp.http
        .get('/api/leave/approvals')
        .set(auth)
        .set('Accept-Language', language)
        .expect(200);
      return (answer.body as PendingApprovals).items.map((item) => item.id);
    };
    const [first] = await reasons('en');
    const read = async (language: string) => {
      const detail = await testApp.http
        .get(`/api/leave/requests/${first ?? ''}`)
        .set(auth)
        .set('Accept-Language', language)
        .expect(200);
      return (detail.body as LeaveRequestDetail).reason;
    };
    expect(await read('en')).toMatch(/^[\x20-\x7e]+$/);
    expect(await read('ar')).toMatch(/[\u0600-\u06ff]/);
  });
});

describe('the files of the demo are in the language on screen', () => {
  const ARABIC = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufefc]/;
  /** What stays Latin in Arabic: the product's name, request codes and employee numbers. */
  const ALLOWED = /HRFlow|R-\d+|EMP-\d+/g;

  async function wordsOf(visitor: Visitor, path: string, locale: 'ar' | 'en'): Promise<string[]> {
    const response = await testApp.http
      .get(`/api${path}`)
      .set(visitor.auth)
      .set('Accept-Language', locale)
      .buffer(true)
      .parse((incoming, done) => {
        const parts: Buffer[] = [];
        incoming.on('data', (part: Buffer) => parts.push(part));
        incoming.on('end', () => {
          done(null, Buffer.concat(parts));
        });
      })
      .expect(200);
    const body = response.body as Buffer;
    if (String(response.headers['content-type']).includes('pdf'))
      return (await pdfText(body)).split('\n').slice(1);
    // The words of a workbook, without its markup.
    return [...unzip(body)]
      .filter(([name]) => /sharedStrings|sheet\d+\.xml/.test(name))
      .flatMap(([, xml]) =>
        [...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => match[1] ?? ''),
      );
  }

  async function files(visitor: Visitor): Promise<string[]> {
    const payslips = (await testApp.http.get('/api/me/payslips').set(visitor.auth).expect(200))
      .body as { id: string }[];
    return payslips.map(({ id }) => `/payslips/${id}/pdf?locale=`);
  }

  it.each(['ar', 'en'] as const)(
    'payslips, reports, summaries and attachments (%s)',
    async (locale) => {
      await reset();
      const [owner, manager, employee] = [
        await visit('owner'),
        await visit('manager'),
        await visit('employee'),
      ];
      const { runs } = (await testApp.http.get('/api/payroll/runs').set(owner.auth).expect(200))
        .body as PayrollRunList;
      const { items } = (
        await testApp.http.get('/api/leave/approvals').set(manager.auth).expect(200)
      ).body as PendingApprovals;
      const withFile = items.find((item) => item.code === 'R-1052');
      const downloads: [Visitor, string][] = [
        ...(await files(owner)).map((path): [Visitor, string] => [owner, path]),
        ...(await files(manager)).map((path): [Visitor, string] => [manager, path]),
        ...(await files(employee)).map((path): [Visitor, string] => [employee, path]),
        ...runs.map((run): [Visitor, string] => [owner, `/payroll/runs/${run.id}/export?locale=`]),
        ...['pdf', 'xlsx'].map((format): [Visitor, string] => [
          ...([owner, `/reports/attendance/export?range=30&format=${format}&locale=`] as const),
        ]),
        [owner, '/reports/leave-balances/export?locale='],
        [manager, `/leave/requests/${withFile?.id ?? ''}/attachment?locale=`],
      ];
      expect(downloads.length).toBeGreaterThan(10);
      for (const [visitor, path] of downloads) {
        const words = await wordsOf(visitor, `${path}${locale}`, locale);
        expect(words.length, path).toBeGreaterThan(5);
        const wrong = words.filter((word) =>
          locale === 'en' ? ARABIC.test(word) : /[A-Za-z]/.test(word.replace(ALLOWED, '')),
        );
        expect(wrong, path).toEqual([]);
      }
    },
    60_000,
  );

  it('only in the demo: another company keeps the words it typed', async () => {
    const typed = 'بدل مواصلات';
    const { id } = await testApp.prisma.user.findFirstOrThrow({
      where: { companyId: other.session.user.company.id },
    });
    await testApp.prisma.user.update({ where: { id }, data: { jobTitle: typed } });
    const profile = await testApp.http
      .get('/api/me')
      .set('Authorization', `Bearer ${other.session.accessToken}`)
      .set('Accept-Language', 'en')
      .expect(200);
    expect(profile.text).toContain(typed);
    expect(inLanguage(typed, 'en')).not.toBe(typed);
  });
});

describe('9d-C6 visitors never learn about each other', () => {
  it('keeps no address, browser, location or known device, and sends no alert', async () => {
    await reset();
    await testApp.prisma.company.update({
      where: { id: demoId },
      data: { officeRestricted: true },
    });
    const { auth, session } = await visit('employee');
    await testApp.http
      .post('/api/attendance/check-in')
      .set(auth)
      .set('X-Forwarded-For', '198.18.77.77')
      .send({ latitude: 31.2, longitude: 29.9, accuracyMeters: 5, confirmDayOff: true })
      .expect(200);
    const row = await testApp.prisma.attendance.findFirstOrThrow({
      where: { userId: session.user.id },
      orderBy: { workDate: 'desc' },
    });
    expect([row.checkInLatitude, row.checkInLongitude, row.checkInDistanceMeters]).toEqual([
      ...[null, null, null],
    ]);
    const log = await testApp.prisma.auditLog.findMany({ where: { companyId: demoId } });
    expect(JSON.stringify(log)).not.toContain('198.18.77.77');
    expect(log.filter((entry) => entry.action.startsWith('session.'))).toEqual([]);
    const tokens = await testApp.prisma.refreshToken.findMany({ where: { companyId: demoId } });
    expect(new Set(tokens.map((token) => token.userAgent))).toEqual(new Set([DEMO_DEVICE]));
    expect(await testApp.prisma.knownDevice.count({ where: { companyId: demoId } })).toBe(0);
    expect(await testApp.prisma.signInAlert.count({ where: { companyId: demoId } })).toBe(0);
  });

  it('lists only the visit asking, and leaving ends only that one', async () => {
    const [first, second] = [await visit('owner'), await visit('owner')];
    const devices = await withRefreshCookies(
      testApp.http.get('/api/auth/sessions').set(first.auth),
      first.refreshToken,
      first.csrfToken,
    ).expect(200);
    const { items } = devices.body as ActiveSessionList;
    expect(items).toHaveLength(1);
    expect(items[0]?.current).toBe(true);
    expect(JSON.stringify(items)).not.toMatch(/Secret|demo/i);
    await withRefreshCookies(
      testApp.http.post('/api/auth/sign-out'),
      first.refreshToken,
      first.csrfToken,
    ).expect(204);
    await testApp.http.get('/api/auth/me').set(first.auth).expect(401);
    await testApp.http.get('/api/auth/me').set(second.auth).expect(200);
  });

  it('ends every visit when the demo is switched off', async () => {
    const visitor = await visit('owner');
    testApp.environment.DEMO_MODE = false;
    await testApp.http.get('/api/auth/me').set(visitor.auth).expect(401);
    await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      visitor.refreshToken,
      visitor.csrfToken,
    ).expect(401);
  });
});

describe('9d-C6 the hourly reset', () => {
  /** One fingerprint per table over every row of every other company in the database. */
  async function fingerprints(): Promise<Record<string, string | null>> {
    const tables = await testApp.prisma.$queryRaw<{ name: string }[]>`
      SELECT table_name AS name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'companyId' ORDER BY 1`;
    const found: Record<string, string | null> = {};
    for (const [name, column] of [
      ...tables.map((table) => [table.name, 'companyId'] as const),
      ['Company', 'id'] as const,
    ]) {
      const [row] = await testApp.prisma.$queryRawUnsafe<{ hash: string | null }[]>(
        `SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) AS hash FROM "${name}" t WHERE t."${column}" <> $1::uuid`,
        demoId,
      );
      found[name] = row?.hash ?? null;
    }
    return found;
  }

  it('changes nothing in any other company', async () => {
    const before = await fingerprints();
    expect(Object.keys(before).length).toBeGreaterThan(12);
    await reset();
    expect(await fingerprints()).toEqual(before);
  }, 60_000);

  it('puts the sample data back and leaves visitors signed in', async () => {
    const { auth, session } = await visit('employee');
    await testApp.http
      .post('/api/attendance/check-in')
      .set(auth)
      .send({ confirmDayOff: true })
      .expect(200);
    const attendance = () => testApp.prisma.attendance.count({ where: { companyId: demoId } });
    await reset();
    const rows = await attendance();
    await reset();
    expect(await attendance()).toBe(rows);
    const requests = await testApp.prisma.leaveRequest.findMany({ where: { companyId: demoId } });
    expect(requests.map((request) => request.code).sort()).toEqual(
      LEAVE_REQUESTS.map((request) => request.code).sort(),
    );
    const visits = { companyId: demoId, entityType: 'attendance' };
    expect(await testApp.prisma.auditLog.count({ where: visits })).toBe(0);
    expect(await testApp.prisma.user.count({ where: { companyId: demoId } })).toBe(
      EMPLOYEES.length,
    );
    const mine = await testApp.http.get('/api/leave/requests').set(auth).expect(200);
    expect((mine.body as LeaveRequestList).items).toBeDefined();
    expect(session.user.demo).toBe(true);
  }, 60_000);

  it('shows the old data until the new is complete, payroll too, and lets people sign in meanwhile', async () => {
    const { prisma } = testApp;
    const where = { companyId: demoId };
    // A month is missing, so this reset has payroll to write as well.
    const lastRun = async () =>
      prisma.payrollRun.findFirstOrThrow({ where, orderBy: { month: 'desc' } });
    const { month } = await lastRun();
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const runs = await tx.payrollRun.findMany({
        where: { ...where, month },
        select: { id: true },
      });
      const runId = { in: runs.map(({ id }) => id) };
      await tx.payslipLine.deleteMany({ where: { ...where, payslip: { runId } } });
      await tx.payslip.deleteMany({ where: { runId } });
      await tx.payrollDayDecision.deleteMany({ where: { runId } });
      await tx.payrollRun.deleteMany({ where: { id: runId } });
    });
    const state = async () => ({
      requests: (await prisma.leaveRequest.findMany({ where, select: { id: true } }))
        .map(({ id }) => id)
        .sort(),
      runs: (await prisma.payrollRun.findMany({ where, orderBy: { month: 'asc' } })).map(
        (run) => run.status,
      ),
    });
    const before = await state();
    expect(before.runs).toEqual(['approved']);
    const progress = { done: false };
    const running = reset().finally(() => {
      progress.done = true;
    });
    let seen = 0;
    let signedIn = 0;
    for (;;) {
      const now = await state();
      if (now.requests[0] === before.requests[0]) {
        expect(now.requests).toEqual(before.requests);
        await visit('employee');
        if (!progress.done) signedIn += 1;
      } else expect(now.runs).toEqual(['approved', 'approved']);
      seen += 1;
      if (progress.done) break;
    }
    await running;
    expect(seen).toBeGreaterThan(1);
    expect(signedIn).toBeGreaterThan(0);
    const after = await state();
    expect(after.runs).toEqual(['approved', 'approved']);
    expect(after.requests).toHaveLength(before.requests.length);
    expect(after.requests[0]).not.toBe(before.requests[0]);
  }, 60_000);

  it('keeps the old data, every row of it, when it fails at the very end', async () => {
    const rows = async () => {
      const where = { companyId: demoId };
      return JSON.stringify([
        await testApp.prisma.leaveRequest.findMany({ where, orderBy: { id: 'asc' } }),
        await testApp.prisma.attendance.findMany({ where, orderBy: { id: 'asc' } }),
        await testApp.prisma.notification.findMany({ where, orderBy: { id: 'asc' } }),
      ]);
    };
    const before = await rows();
    const failing = vi.spyOn(payrollStep, 'ensureDemoPayroll').mockRejectedValue(new Error('full'));
    try {
      await expect(reset()).rejects.toThrow('full');
    } finally {
      failing.mockRestore();
    }
    expect(await rows()).toBe(before);
    await visit('owner');
  }, 60_000);

  it("a visitor's change waits for the new data", async () => {
    const { auth } = await visit('employee');
    const order: string[] = [];
    await testApp.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${DEMO_DATA_LOCK})`;
        void testApp.http
          .post('/api/attendance/check-in')
          .set(auth)
          .send({ confirmDayOff: true })
          .then(() => order.push('check-in'));
        await testApp.http.get('/api/attendance/today').set(auth).expect(200);
        await new Promise((resolve) => setTimeout(resolve, 500));
        order.push('reset');
      },
      { timeout: 20_000 },
    );
    await vi.waitFor(() => {
      expect(order).toEqual(['reset', 'check-in']);
    }, 5_000);
  }, 30_000);

  it('run twice at the same moment leaves one company and one set of data', async () => {
    const [first, second] = await Promise.all([reset(), reset()]);
    expect(first).toBe(second);
    expect(await testApp.prisma.leaveRequest.count({ where: { companyId: demoId } })).toBe(
      LEAVE_REQUESTS.length,
    );
  }, 60_000);

  describe('and payroll', () => {
    const now = () => testApp.app.get(Clock).now();
    const month = (back: number) =>
      new Date(Date.UTC(now().getUTCFullYear(), now().getUTCMonth() - back, 1))
        .toISOString()
        .slice(0, 7);
    /** Everything about the demo's payroll, as stored. */
    const stored = async () => {
      const where = { companyId: demoId };
      const { prisma } = testApp;
      return {
        runs: await prisma.payrollRun.findMany({ where, orderBy: { month: 'asc' } }),
        payslips: await prisma.payslip.findMany({ where, orderBy: { id: 'asc' } }),
        lines: await prisma.payslipLine.findMany({
          where,
          orderBy: [{ payslipId: 'asc' }, { position: 'asc' }],
        }),
        salaries: await prisma.employeeSalary.findMany({ where, orderBy: { id: 'asc' } }),
      };
    };

    it('two resets in a row leave the two approved months exactly as they were', async () => {
      const before = await stored();
      expect(before.runs.map((run) => [run.month, run.status])).toEqual([
        [month(2), 'approved'],
        [month(1), 'approved'],
      ]);
      expect(before.payslips.length).toBeGreaterThan(20);
      await reset();
      await reset();
      expect(await stored()).toEqual(before);
    }, 60_000);

    it('a new month adds one approved run and touches no older one', async () => {
      const before = await stored();
      const today = now();
      // The first Wednesday of next month. A fixed number of days can jump over a whole month: 30 December + 35 days
      // is in February, and then two finished months are missing instead of one.
      const later = new Date(today);
      do later.setUTCDate(later.getUTCDate() + 7);
      while (later.getUTCMonth() === today.getUTCMonth());
      vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(later);
      try {
        await reset();
        const after = await stored();
        expect(after.runs).toHaveLength(3);
        expect(after.runs.slice(0, 2)).toEqual(before.runs);
        const old = new Set(before.payslips.map(({ id }) => id));
        expect(after.payslips.filter(({ id }) => old.has(id))).toEqual(before.payslips);
        expect(after.salaries).toEqual(before.salaries);
        expect(after.runs[2]).toMatchObject({ month: month(1), status: 'approved' });
      } finally {
        vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(today);
        await reset();
      }
    }, 90_000);

    it('is there to read, by the owner only, and nothing in it can be changed', async () => {
      const { auth } = await visit('owner');
      const list = await testApp.http.get('/api/payroll/runs').set(auth).expect(200);
      const [run] = (list.body as PayrollRunList).runs;
      if (!run) throw new Error('No run');
      await testApp.http.get(`/api/payroll/runs/${run.id}`).set(auth).expect(200);
      const refused = await testApp.http
        .post('/api/payroll/runs')
        .set(auth)
        .send({ month: month(0) });
      expect(refused.status).toBe(403);
      for (const role of ['manager', 'employee'] as const) {
        const visitor = await visit(role);
        await testApp.http.get('/api/payroll/runs').set(visitor.auth).expect(403);
        const mine = await testApp.http.get('/api/me/payslips').set(visitor.auth).expect(200);
        expect((mine.body as unknown[]).length).toBeGreaterThan(1);
      }
    });
  });
});
