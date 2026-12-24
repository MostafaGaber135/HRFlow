// The public demo speaks one language at a time: every page, tab, menu and dialog of the owner, a manager and an
// employee, in English and in Arabic. The files are read in apps/api/test/demo.integration.test.ts.
import { expect, test } from '@playwright/test';
import { enter, openEverything, visitEveryPage, type DemoRole } from './visitor';
import { strangeWords } from './words';

/** Pages a role must have been on, so a crawl that finds nothing does not pass. */
const MUST_SEE: Record<DemoRole, readonly string[]> = {
  owner: [
    ...['/dashboard', '/approvals', '/approvals/:id', '/team', '/reports', '/home', '/leave/new'],
    ...['/requests', '/leave/balances', '/admin/employees', '/admin/payroll', '/admin/payroll/:id'],
    ...[
      '/admin/roles',
      '/admin/settings',
      '/admin/audit',
      '/profile',
      '/my-month',
      '/payslips/:id',
    ],
  ],
  manager: ['/dashboard', '/approvals', '/approvals/:id', '/team', '/reports', '/payslips/:id'],
  employee: ['/home', '/leave/new', '/requests', '/leave/balances', '/my-month', '/payslips/:id'],
};

for (const role of ['owner', 'manager', 'employee'] as const)
  for (const language of ['en', 'ar'] as const)
    test(`${role}: every page and what opens on it, in ${language}`, async ({ page }) => {
      await enter(page, role, language);
      const problems: string[] = [];
      const note = async (where: string) => {
        const words = await strangeWords(page, language);
        problems.push(...words.map((word) => `${where}: ${word}`));
      };
      const pages = await visitEveryPage(page, async (path) => {
        await note(path);
        await openEverything(page, (name) => note(`${path} > ${name}`));
      });
      expect.soft(MUST_SEE[role].filter((kind) => !pages.includes(kind))).toEqual([]);
      expect([...new Set(problems)]).toEqual([]);
    });
