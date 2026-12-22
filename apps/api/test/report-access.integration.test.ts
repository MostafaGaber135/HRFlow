// BUG-F4: the shared table that decides which report sections the page shows is the one the API enforces. Every
// combination of the report permissions is tried against every report route.
import {
  canOpenReport,
  REPORT_SECTIONS,
  type PermissionKey,
  type ReportSection,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addPerson,
  createTestApp,
  setRolePermissions,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const PATHS: Record<ReportSection, string> = {
  attendance: '/api/reports/attendance',
  attendanceExport: '/api/reports/attendance/export?format=xlsx&locale=en',
  leaveBalances: '/api/reports/leave-balances',
  leaveBalancesExport: '/api/reports/leave-balances/export?locale=en',
};
const COMBINATIONS: PermissionKey[][] = [
  [],
  ['rp.view'],
  ['rp.export'],
  ['rp.view', 'rp.export'],
  ['rp.view', 'lv.team'],
  ['rp.view', 'lv.pol'],
  ['rp.view', 'rp.export', 'lv.all'],
  ['lv.all', 'lv.pol', 'lv.team'],
];

let testApp: TestApp;
let company: SignedInCompany;
let employee: SignedInPerson;

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp);
  employee = await addPerson(testApp, company, 'employee');
});
afterAll(async () => {
  await testApp.close();
});

describe('BUG-F4 report permissions match the page', () => {
  it.each(COMBINATIONS.map((keys) => ({ keys, name: keys.join(' + ') || 'nothing' })))(
    'BUG-F4 with $name the API serves exactly the sections the page shows',
    async ({ keys }) => {
      const permissions: PermissionKey[] = ['att.self', ...keys];
      await setRolePermissions(testApp, company, 'employee', permissions);
      for (const section of REPORT_SECTIONS) {
        const { status } = await testApp.http
          .get(PATHS[section])
          .set('Authorization', `Bearer ${employee.token}`);
        expect({ section, status }).toEqual({
          section,
          status: canOpenReport(permissions, section) ? 200 : 403,
        });
      }
    },
  );
});
