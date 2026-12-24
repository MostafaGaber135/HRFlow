// The same checks under harder conditions: 200% zoom, larger text, very long names and amounts, long lists, empty
// pages, the on-screen keyboard, a notch, and a window made slowly wider.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp, settle, type Mode } from '../visual/screen-steps';
import type { ScreenCase } from '../visual/screen-cases';
import { auditLayout } from './audit';
import { nameOf, type Size } from './sizes';
import { emptied, stretched } from './stretch';
import { PAGES } from './surfaces';

const QUICK = process.env.RESPONSIVE_SET === 'quick';
const FILL_TIMEOUT_MS = 2_000;
const EDGE_TRIES = 5;
const MODES: readonly Mode[] = [
  { locale: 'ar', theme: 'dark', reference: 'prototype' },
  { locale: 'en', theme: 'light', reference: 'prototype' },
];
const MAIN_SCREENS = QUICK
  ? ['03-EmployeeHome', '16-Employees']
  : [
      ...['01-LoginScreen', '02-SignupScreen', '03-EmployeeHome', '05-LeaveRequest'],
      ...['06-MyRequests', '08-Approvals', '09-TeamAttendance', '14-Reports', '15-AdminDashboard'],
      ...['16-Employees', 'Payroll', 'PayrollRun', 'MyMonth', 'Payslip', 'ActivityLog'],
    ];
const MAIN_PAGES = PAGES.filter(({ screen }) => MAIN_SCREENS.includes(screen));

async function visit(
  page: Page,
  entry: ScreenCase,
  mode: Mode,
  reshape?: (body: unknown) => unknown,
): Promise<void> {
  await prepareApp(page, mode);
  await mockApi(page, entry.role, { ...entry.scenario, locale: mode.locale, reshape });
  await page.goto(entry.path, {
    waitUntil: entry.scenario?.team === 'loading' ? 'load' : 'networkidle',
  });
  // What a step waits for may be missing from an empty page or carry a longer name.
  page.setDefaultTimeout(FILL_TIMEOUT_MS);
  await entry.fill?.(page).catch(() => undefined);
  page.setDefaultTimeout(0);
  await settle(page);
}

async function problemsAt(page: Page, sizes: readonly Size[], touch: boolean): Promise<string[]> {
  const problems = new Map<string, string[]>();
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.waitForTimeout(40);
    for (const problem of await auditLayout(page, { touch }))
      problems.set(problem, [...(problems.get(problem) ?? []), nameOf(size)]);
  }
  return [...problems].map(([problem, seen]) => `${problem} [${seen.join(' ')}]`);
}

const wide = (width: number, height: number): Size => ({ width, height });
const STRETCH_SIZES = [
  ...[wide(280, 653), wide(390, 844), wide(768, 1024), wide(1024, 768), wide(1366, 768)],
  wide(2560, 1440),
];
/** What a window of 1280x720, 1366x768, 1920x1080 and 820x1180 leaves for the page at 200%. */
const ZOOMED_SIZES = [wide(640, 360), wide(683, 384), wide(960, 540), wide(410, 590)];
const TEXT_SIZES = [wide(430, 932), wide(768, 1024), wide(1366, 768), wide(1920, 1080)];

for (const mode of MODES) {
  test.describe(mode.locale, () => {
    for (const entry of QUICK ? MAIN_PAGES : PAGES) {
      test(`long names, large amounts and long lists: ${entry.screen}`, async ({
        page,
        hasTouch,
      }) => {
        await visit(page, entry, mode, stretched);
        expect(await problemsAt(page, STRETCH_SIZES, hasTouch)).toEqual([]);
      });

      test(`nothing to show: ${entry.screen}`, async ({ page, hasTouch }) => {
        await visit(page, entry, mode, emptied);
        expect(await problemsAt(page, STRETCH_SIZES, hasTouch)).toEqual([]);
      });

      test(`200% zoom and larger text: ${entry.screen}`, async ({
        page,
        hasTouch,
        browserName,
      }) => {
        await visit(page, entry, mode);
        const zoomed = await problemsAt(page, ZOOMED_SIZES, hasTouch);
        expect(zoomed).toEqual([]);
        if (browserName !== 'chromium') return;
        // The "Large" and "Very large" text of the browser's settings, 20px and 24px instead of 16px.
        const session = await page.context().newCDPSession(page);
        await session.send('Page.setFontSizes', { fontSizes: { standard: 20 } });
        const large = await problemsAt(page, [wide(360, 640), wide(1024, 768)], hasTouch);
        await session.send('Page.setFontSizes', { fontSizes: { standard: 24 } });
        const veryLarge = await problemsAt(page, TEXT_SIZES, hasTouch);
        expect({ large, veryLarge }).toEqual({ large: [], veryLarge: [] });
      });
    }

    for (const entry of MAIN_PAGES)
      test(`a window made slowly wider: ${entry.screen}`, async ({ page, hasTouch }) => {
        await visit(page, entry, mode);
        const step = QUICK ? 80 : 20;
        const widths = Array.from({ length: Math.floor((1920 - 280) / step) + 1 }, (_, index) =>
          wide(280 + index * step, 900),
        );
        expect(await problemsAt(page, widths, hasTouch)).toEqual([]);
      });
  });
}

/** The part of the screen a phone's keyboard leaves. */
const KEYBOARDS = [
  { phone: wide(390, 844), left: 508 },
  { phone: wide(320, 568), left: 315 },
  { phone: wide(844, 390), left: 190 },
];
const FORMS = PAGES.filter(({ screen }) =>
  [
    ...['01-LoginScreen', '02-SignupScreen', '05-LeaveRequest', '08-Approvals'],
    ...['13-RequestDetail', '17-AddEmployeeDrawer', 'PayrollPerson', 'PayrollSettings'],
  ].includes(screen),
);
const FIELDS =
  'input:not([type=checkbox], [type=radio], [type=range], [type=file]):enabled, textarea:enabled';

/** Whether the middle of the element can be seen and touched. */
const reachable = (locator: Locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return top !== null && (element.contains(top) || top.contains(element));
  });

for (const entry of QUICK ? FORMS.slice(0, 3) : FORMS)
  test(`the keyboard over a form: ${entry.screen}`, async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'Only phones and tablets have a keyboard on the screen');
    await visit(page, entry, MODES[0] as Mode);
    const hidden: string[] = [];
    for (const { phone, left } of KEYBOARDS) {
      await page.setViewportSize(phone);
      const scope = page.locator('[role=dialog]').filter({ visible: true });
      const form = (await scope.count()) > 0 ? scope.last() : page.locator('body');
      const fields = form.locator(FIELDS).filter({ visible: true });
      for (let index = 0; index < (await fields.count()); index += 1) {
        const field = fields.nth(index);
        await page.setViewportSize(phone);
        await field.focus();
        await page.setViewportSize({ width: phone.width, height: left });
        await page.waitForTimeout(100);
        // What a phone's browser does once its keyboard is up.
        await field.evaluate((element) => {
          element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        });
        await page.waitForTimeout(60);
        if (!(await reachable(field)))
          hidden.push(
            `${nameOf(phone)}: ${(await field.getAttribute('aria-label')) ?? (await field.getAttribute('id')) ?? ''} is behind something`,
          );
      }
      const send = form.locator('button[type=submit], [role=dialog] button').last();
      if ((await send.count()) > 0) {
        await send.scrollIntoViewIfNeeded();
        if (!(await reachable(send))) hidden.push(`${nameOf(phone)}: the button is out of reach`);
      }
    }
    expect(hidden).toEqual([]);
  });

interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}
const NOTCHES: readonly { size: Size; insets: Insets }[] = [
  { size: wide(390, 844), insets: { top: 47, bottom: 34, left: 0, right: 0 } },
  { size: wide(844, 390), insets: { top: 0, bottom: 21, left: 47, right: 47 } },
  { size: wide(667, 375), insets: { top: 0, bottom: 21, left: 44, right: 44 } },
];

/** Controls and texts under the notch, the rounded corners or the home bar. */
function underTheEdges(insets: Insets): string[] {
  const found = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element?.checkVisibility() || !node.textContent?.trim()) continue;
    if (element.closest('.sr-only, script, style')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!top || !element.contains(top)) continue;
    const outside =
      box.left < insets.left - 1 ||
      box.right > innerWidth - insets.right + 1 ||
      box.top < insets.top - 1;
    // What scrolls may pass under the home bar; what is fixed there may not.
    const fixedBelow =
      box.bottom > innerHeight - insets.bottom + 1 &&
      element.closest('nav, [role=dialog] > :last-child, [role=menu]') !== null;
    if (outside || fixedBelow) found.add(node.textContent.trim().slice(0, 40));
  }
  return [...found];
}

for (const mode of MODES)
  for (const entry of PAGES.filter(({ screen }) =>
    [
      ...['01-LoginScreen', '03-EmployeeHome', '04-CheckoutConfirm', '16-Employees'],
      ...['17-AddEmployeeDrawer', '08-Approvals', 'PayrollRunPerson', 'Terms'],
    ].includes(screen),
  ))
    test(`a notch and a home bar: ${entry.screen} (${mode.locale})`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'Only Chromium can pretend to have a notch');
      await visit(page, entry, mode);
      const session = await page.context().newCDPSession(page);
      const found: string[] = [];
      for (const { size, insets } of NOTCHES) {
        await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
        await page.setViewportSize(size);
        await page.waitForTimeout(60);
        let under = await page.evaluate(underTheEdges, insets);
        // The edges reach the page a moment after its size: only what stays under them is a problem.
        for (let tries = 0; under.length > 0 && tries < EDGE_TRIES; tries += 1) {
          await page.waitForTimeout(200);
          under = await page.evaluate(underTheEdges, insets);
        }
        found.push(...under.map((text) => `${nameOf(size)}: ${text}`));
      }
      expect(found).toEqual([]);
    });
