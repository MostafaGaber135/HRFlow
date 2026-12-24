// Who can never see a salary, asked of the server itself: a line manager about their own direct reports, on every GET
// route the API has, its exports, searches, notifications and mails; and an approved payslip opened by its address.
import type { Type } from '@nestjs/common';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import {
  isPayrollPermission,
  isWorkingDay,
  listDatesInRange,
  PERMISSION_KEYS,
  type PayrollRun,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  addPerson,
  adminOf,
  backdateCompany,
  createTestApp,
  setRolePermissions,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';
import { unzip } from './support/unzip.js';

/** 54,321.00 EGP: a number nothing else in the company contains, with or without separators and in piasters. */
const SALARY_PIASTERS = 5_432_100;
const SALARY = /54[,.\u066c]?321/;
const UUID = /[0-9a-f]{8}-[0-9a-f-]{27}/gi;
const GET_METHOD = 0;
const CALENDAR = { workingWeekdays: [0, 1, 2, 3, 4], holidays: [] };

let testApp: TestApp;
let company: SignedInCompany;
let owner: SignedInPerson;
let manager: SignedInPerson;
let employee: SignedInPerson;
let colleague: SignedInPerson;
let stranger: SignedInPerson;
let runId = '';
let payslipId = '';

const auth = ({ token }: SignedInPerson) => ({ Authorization: `Bearer ${token}` });
const get = (person: SignedInPerson, path: string) =>
  testApp.http.get(`/api${path}`).set(auth(person));
const post = (person: SignedInPerson, path: string, body: object = {}) =>
  testApp.http.post(`/api${path}`).set(auth(person)).send(body);

/** Everything a response says, without its ids (a random one could contain the digits). */
async function answerTo(person: SignedInPerson, path: string) {
  const response = await get(person, path)
    .buffer(true)
    .parse((incoming, done) => {
      const parts: Buffer[] = [];
      incoming.on('data', (part: Buffer) => parts.push(part));
      incoming.on('end', () => {
        done(null, Buffer.concat(parts));
      });
    });
  const body = response.body as Buffer;
  const isExcel = String(response.headers['content-type']).includes('spreadsheetml');
  const text = isExcel ? [...unzip(body).values()].join('\n') : body.toString();
  return { status: response.status, text: text.replace(UUID, '') };
}

/** Every GET route of the application, as Nest registered it: a route added later is covered without a change here. */
function getRoutes(): string[] {
  const scanner = new MetadataScanner();
  return testApp.app
    .get(DiscoveryService)
    .getControllers()
    .flatMap(({ instance, metatype }) => {
      const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
      const base = Reflect.getMetadata('path', metatype as Type) as string;
      return scanner.getAllMethodNames(prototype).flatMap((name) => {
        const handler = prototype[name] as object;
        if (Reflect.getMetadata('method', handler) !== GET_METHOD) return [];
        const path = Reflect.getMetadata('path', handler) as string;
        return [`/${base}/${path}`.replace(/\/{2,}/g, '/').replace(/(?<=.)\/$/, '')];
      });
    });
}

const QUERIES = [
  '',
  '?q=employee',
  '?q=54321',
  '?range=30',
  '?month=2026-11',
  '?date=2026-11-10',
  '?entity=payroll',
  '?locale=en',
  '?range=30&format=xlsx&locale=en',
];

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp, { companyName: 'Privacy Co' });
  stranger = adminOf(await signUpCompany(testApp, { companyName: 'Elsewhere' }));
  owner = adminOf(company);
  [manager, employee, colleague] = [
    await addPerson(testApp, company, 'manager'),
    await addPerson(testApp, company, 'employee'),
    await addPerson(testApp, company, 'employee'),
  ];
  await backdateCompany(testApp, company);
  const { prisma } = testApp;
  const companyId = company.session.user.company.id;
  await prisma.user.updateMany({
    where: { id: { in: [employee.id, colleague.id] } },
    data: { managerId: manager.id },
  });
  await prisma.attendance.createMany({
    data: listDatesInRange('2026-11-01', '2026-11-30')
      .filter((date) => isWorkingDay(date, CALENDAR))
      .map((date) => ({
        ...{ companyId, userId: employee.id, workDate: new Date(date), status: 'present' as const },
        checkInAt: new Date(`${date}T07:00:00Z`),
      })),
  });
  vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(new Date('2026-12-02T10:00:00Z'));
  await post(owner, `/payroll/people/${employee.id}/salaries`, {
    ...{ amountPiasters: SALARY_PIASTERS, startsOn: '2026-01-01' },
  }).expect(201);
  const run = (await post(owner, '/payroll/runs', { month: '2026-11' }).expect(201))
    .body as PayrollRun;
  runId = run.id;
  payslipId = run.payslips.find(({ userId }) => userId === employee.id)?.id ?? '';
  await post(owner, `/payroll/runs/${runId}/review`).expect(200);
  await post(owner, `/payroll/runs/${runId}/approve`, { confirm: true }).expect(200);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('a manager with direct reports', () => {
  /** Every route, with every id of the report that fits its place, and every query. */
  async function sweep(person: SignedInPerson) {
    const opened: string[] = [];
    const told: string[] = [];
    for (const route of getRoutes()) {
      const ids = /:\w+/.test(route) ? [employee.id, payslipId, runId] : [''];
      for (const id of ids)
        for (const query of QUERIES) {
          const path = `${route.replace(/:\w+/g, id)}${query}`;
          const { status, text } = await answerTo(person, path);
          expect(status, path).toBeLessThan(500);
          if (status === 200) opened.push(`${route}${query}`);
          if (SALARY.test(text)) told.push(path);
        }
    }
    return { opened, told };
  }

  it(
    'gets no salary from any page, search or export of the API',
    { timeout: 120_000 },
    async () => {
      const { opened, told } = await sweep(manager);
      // The sweep did reach the pages that show the reports.
      expect(opened).toEqual(
        expect.arrayContaining([
          '/attendance/team?q=employee',
          '/leave/approvals',
          '/employees?q=employee',
          '/reports/attendance?range=30',
          '/reports/attendance/export?range=30&format=xlsx&locale=en',
          '/reports/leave-balances/export?locale=en',
          '/notifications',
        ]),
      );
      expect(opened.filter((path) => path.startsWith('/payroll'))).toEqual([]);
      expect(told).toEqual([]);
    },
  );

  it('gets none with every other permission either', { timeout: 120_000 }, async () => {
    await setRolePermissions(
      testApp,
      company,
      'manager',
      PERMISSION_KEYS.filter((key) => !isPayrollPermission(key) && key !== 'pp.roles'),
    );
    const { opened, told } = await sweep(manager);
    expect(opened).toEqual(
      expect.arrayContaining(['/audit?entity=payroll', '/employees/:id/sensitive']),
    );
    expect(told).toEqual([]);
  });

  it('is told nothing about their pay in notifications or mail', async () => {
    const mine = await testApp.prisma.notification.findMany({ where: { recipientId: manager.id } });
    expect(mine.filter(({ messageKey }) => messageKey.startsWith('payroll.'))).toEqual([]);
    const all = await testApp.prisma.notification.findMany({
      where: { companyId: company.session.user.company.id },
    });
    expect(all.map(({ messageKey }) => messageKey)).toContain('payroll.payslipReady');
    expect(JSON.stringify([all, testApp.outbox]).replace(UUID, '')).not.toMatch(SALARY);
  });

  it('the owner does see it, so the search above would have found it', async () => {
    expect((await answerTo(owner, `/payroll/runs/${runId}`)).text).toMatch(SALARY);
    expect((await answerTo(owner, `/payroll/runs/${runId}/export?locale=en`)).text).toMatch(SALARY);
  });
});

describe('an approved payslip opened by its address', () => {
  it('opens for its owner and for the company owner', async () => {
    for (const person of [employee, owner]) {
      await get(person, `/payslips/${payslipId}`).expect(200);
      await get(person, `/payslips/${payslipId}/pdf?locale=ar`).expect(200);
    }
  });

  it('answers everybody else exactly as an address that never existed', async () => {
    /** The answer without what is different in every answer. */
    const answer = async (person: SignedInPerson, id: string, file: string) => {
      const response = await get(person, `/payslips/${id}${file}`);
      const body = response.body as object;
      const text = JSON.stringify(body)
        .replaceAll(UUID, '')
        .replaceAll(/\d{4}-[\dT:.-]+Z/g, '');
      return { status: response.status, type: response.headers['content-type'], text };
    };
    for (const person of [manager, colleague, stranger])
      for (const file of ['', '/pdf?locale=ar', '/pdf?locale=en']) {
        const real = await answer(person, payslipId, file);
        expect(real.status).toBe(404);
        expect(real).toEqual(await answer(person, crypto.randomUUID(), file));
      }
    await testApp.http.get(`/api/payslips/${payslipId}`).expect(401);
    await testApp.http.get(`/api/payslips/${payslipId}/pdf?locale=ar`).expect(401);
  });
});
