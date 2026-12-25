// `pnpm db:refresh-demo` on a throwaway company with the sample people: data ends today, running it twice gives the
// same result, settings and people added by hand stay, and the sample files really download.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AttachmentStorage } from '../src/leave/attachment-storage.js';
import type { DemoCompany } from '../src/demo/data/demo-company.js';
import { refreshDemo } from '../src/demo/data/refresh-steps.js';
import { EMPLOYEES, LEAVE_REQUESTS } from '../src/demo/data/sample-data.js';
import {
  addPerson,
  adminOf,
  createTestApp,
  signUpCompany,
  uniqueEmail,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const WEDNESDAY_NOON = new Date('2026-12-16T10:00:00Z');
const TODAY = new Date('2026-12-16T00:00:00Z');
const RADIUS = 275;
/** Two whole refreshes in one test: 5 to 7 s on a slow computer. */
const TWO_REFRESHES_MS = 30_000;

describe('refreshing the demo data', () => {
  let testApp: TestApp;
  let company: SignedInCompany;
  let demo: DemoCompany;
  let outsider: SignedInPerson;

  const refresh = () =>
    testApp.prisma.$transaction(
      (tx) =>
        refreshDemo(tx, demo, {
          now: WEDNESDAY_NOON,
          language: 'en',
          saveFile: (companyId, content) =>
            testApp.app.get(AttachmentStorage).save(companyId, content),
        }),
      { timeout: TWO_REFRESHES_MS },
    );

  beforeAll(async () => {
    testApp = await createTestApp();
    company = await signUpCompany(testApp);
    outsider = await addPerson(testApp, company, 'employee');
    const companyId = company.session.user.company.id;
    const roles = await testApp.prisma.role.findMany({ where: { companyId } });
    const userIds = new Map<string, string>();
    for (const person of EMPLOYEES) {
      const user = await testApp.prisma.user.create({
        data: {
          companyId,
          email: uniqueEmail(person.key),
          passwordHash: 'unchanged',
          nameAr: person.name.ar,
          nameEn: person.name.en,
          roleId: roles.find((role) => role.key === person.role)?.id ?? '',
          joinedOn: new Date(person.joinedOn),
        },
      });
      userIds.set(person.key, user.id);
    }
    demo = { companyId, userIds };
    await testApp.prisma.company.update({
      where: { id: companyId },
      data: { geofenceRadiusMeters: RADIUS },
    });
    await testApp.prisma.attendance.create({
      data: { companyId, userId: outsider.id, workDate: TODAY, status: 'present' },
    });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it(
    'fills attendance up to today and repeats without piling up',
    async () => {
      const first = await refresh();
      const second = await refresh();
      expect(second.attendanceRows).toBe(first.attendanceRows);
      expect(second.replacedFiles).toHaveLength(2);
      const { companyId } = demo;
      expect(await testApp.prisma.leaveRequest.count({ where: { companyId } })).toBe(
        LEAVE_REQUESTS.length,
      );
      const today = await testApp.prisma.attendance.groupBy({
        by: ['status'],
        where: { companyId, workDate: TODAY, userId: { not: outsider.id } },
        _count: true,
      });
      expect(Object.fromEntries(today.map((row) => [row.status, row._count]))).toEqual({
        present: 6,
        late: 1,
        absent: 2,
        leave: 2,
      });
    },
    TWO_REFRESHES_MS,
  );

  it('keeps settings, accounts and people added by hand', async () => {
    const { companyId, userIds } = demo;
    const saved = await testApp.prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    expect(saved.geofenceRadiusMeters).toBe(RADIUS);
    const users = await testApp.prisma.user.findMany({
      where: { id: { in: [...userIds.values()] } },
    });
    expect(users.every((user) => user.passwordHash === 'unchanged')).toBe(true);
    expect(
      await testApp.prisma.attendance.count({ where: { companyId, userId: outsider.id } }),
    ).toBe(1);
  });

  it('gives the sample attachments real files', async () => {
    const request = await testApp.prisma.leaveRequest.findFirstOrThrow({
      where: { companyId: demo.companyId, code: 'R-1052' },
    });
    const file = await testApp.http
      .get(`/api/leave/requests/${request.id}/attachment`)
      .set('Authorization', `Bearer ${adminOf(company).token}`)
      .buffer(true)
      .expect(200);
    expect(file.headers['content-type']).toContain('application/pdf');
    expect((file.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });
});
