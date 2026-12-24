// Everything a person can have on the screen: each page in each role, the steps of the account and profile pages, and
// whatever opens from a page (menus, lists, calendars, dialogs, drawers and the PDF viewer).
import type { Locator, Page } from '@playwright/test';
import { ACCOUNT_STEPS, openAccountStep } from '../visual/account-steps';
import { LATER_PAGES, PASSWORD_PAGES } from '../visual/later-screens';
import { openProfileStep, PROFILE_STEPS } from '../visual/profile-steps';
import { openScreen, SCREENS, type ScreenCase } from '../visual/screen-cases';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp, settle, type Mode } from '../visual/screen-steps';

export interface Surface {
  name: string;
  open: (page: Page, mode: Mode) => Promise<void>;
  /** A page of its own, so what opens from it is worth pressing. */
  explore?: boolean;
  /** Also press what the menu and the top bar hold; the same on every page, so once for each role. */
  shell?: boolean;
}

const EXTRA: readonly ScreenCase[] = [
  { screen: 'Terms', path: '/terms' },
  { screen: 'EmployeeReviewerHome', path: '/home', role: 'manager' },
  { screen: 'OwnerProfile', path: '/profile', role: 'admin' },
  { screen: 'OwnerNewLeave', path: '/leave/new', role: 'admin' },
];

const SHELL_PATHS = ['/home', '/dashboard', '/approvals'];
const seenShells = new Set<string>();

function firstOfItsRole({ path, role }: ScreenCase): boolean {
  const key = role ?? 'none';
  if (!SHELL_PATHS.includes(path) || seenShells.has(key)) return false;
  seenShells.add(key);
  return true;
}

const pageSurface = (entry: ScreenCase): Surface => ({
  name: entry.screen,
  explore: true,
  shell: firstOfItsRole(entry),
  open: (page, mode) => openScreen(page, entry, mode),
});

export const PAGES: readonly ScreenCase[] = [
  ...SCREENS,
  ...PASSWORD_PAGES,
  ...LATER_PAGES,
  ...EXTRA,
];

export const SURFACES: readonly Surface[] = [
  ...PAGES.map(pageSurface),
  ...ACCOUNT_STEPS.map((step) => ({
    name: `Account ${step}`,
    open: async (page: Page, mode: Mode) => {
      await prepareApp(page, mode);
      await mockApi(page);
      await openAccountStep(page, step);
      await settle(page);
    },
  })),
  ...PROFILE_STEPS.map((step) => ({
    name: `Profile ${step}`,
    open: async (page: Page, mode: Mode) => {
      await prepareApp(page, mode);
      await mockApi(page, 'employee', { picture: true });
      await openProfileStep(page, step);
      await settle(page);
    },
  })),
  ...(
    [
      ['/login', undefined],
      ['/leave/new', 'employee'],
      ['/approvals', 'manager'],
      ['/dashboard', 'admin'],
      ['/admin/settings', 'admin'],
    ] as const
  ).map(([path, role]) => ({
    name: `Demo ${path}`,
    open: async (page: Page, mode: Mode) => {
      await prepareApp(page, mode);
      await mockApi(page, role, { demo: true, payroll: true });
      await page.goto(path, { waitUntil: 'networkidle' });
      await settle(page);
    },
  })),
];

const LAYERS = '[role=dialog], [role=alertdialog], [role=menu], [role=listbox]';
const layers = (page: Page) => page.locator(LAYERS).filter({ visible: true });
const OPENERS = 'button:enabled, [role=combobox]:enabled, summary, [role=tab]';
/** Ends the page, or only changes its language or theme. */
const LEAVE_ALONE = /^(العربية|English|Sign out|تسجيل الخروج|Dark mode|Light mode|الوضع .*)$/;

function openersOf(page: Page, shell: boolean): Locator {
  return page
    .locator(OPENERS)
    .filter({ visible: true })
    .and(page.locator(shell ? '*' : ':not(#root header *, #root nav *)'))
    .and(page.locator(':not(tbody tr:nth-child(n+2) *)'));
}

async function closeAll(page: Page): Promise<void> {
  for (let tries = 0; tries < 4 && (await layers(page).count()) > 0; tries += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
  }
}

/** What one press changed: something opened over the page, another tab's content, or nothing worth a look. */
async function lookAfter(page: Page, opener: Locator, isTab = false): Promise<boolean> {
  await opener.click({ timeout: 2_000 }).catch(() => undefined);
  await page.waitForTimeout(120);
  return isTab || (await layers(page).count()) > 0;
}

const maskDigits = (text: string) => text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

/** The names of everything that can be pressed now, in the page's order. */
const namesOf = async (openers: Locator) =>
  (
    await openers.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('aria-label') ?? element.textContent),
    )
  ).map(maskDigits);

/** Presses everything on the page once; `look` is called with each thing open, and again with what opens from a menu. */
export async function openEverything(
  page: Page,
  { shell }: { shell: boolean },
  look: (name: string, stillOpen: () => Promise<boolean>) => Promise<void>,
): Promise<void> {
  const address = page.url();
  const pressed = new Set<string>();
  for (;;) {
    const openers = openersOf(page, shell);
    const names = await namesOf(openers);
    const index = names.findIndex((name) => !LEAVE_ALONE.test(name) && !pressed.has(name));
    const name = names[index];
    if (name === undefined) return;
    pressed.add(name);
    const opener = openers.nth(index);
    const isTab = (await openers.evaluateAll((all) => all.map((one) => one.role)))[index] === 'tab';
    // What hangs from a button is opened anew at each size, as people do after turning their phone.
    const stillOpen = async () => {
      if (isTab) return true;
      if ((await page.locator('[data-radix-popper-content-wrapper]').count()) > 0)
        await closeAll(page);
      if ((await layers(page).count()) > 0) return true;
      // Found by name again: another size shows other buttons, so its place in the page may have changed.
      const place = (await namesOf(openers)).indexOf(name);
      return place >= 0 && lookAfter(page, openers.nth(place));
    };
    if (await lookAfter(page, opener, isTab)) {
      await look(name, stillOpen);
      const items = page.getByRole('menuitem').filter({ visible: true });
      const labels = await items.allTextContents();
      for (const [place, label] of labels.entries()) {
        if (LEAVE_ALONE.test(label.trim()) || pressed.has(`menu ${label}`)) continue;
        pressed.add(`menu ${label}`);
        if ((await items.count()) === 0)
          await opener.click({ timeout: 2_000 }).catch(() => undefined);
        if (await lookAfter(page, items.nth(place))) {
          await look(`${name} > ${label.trim()}`, async () => (await layers(page).count()) > 0);
        }
        await closeAll(page);
        if (page.url() !== address) await back(page, address);
      }
    }
    await closeAll(page);
    if (page.url() !== address) await back(page, address);
  }
}

async function back(page: Page, address: string): Promise<void> {
  const open = () => page.goto(address, { waitUntil: 'networkidle' });
  // Firefox gives up on the address when the app is still on its way to the page of the last press.
  await open().catch(open);
  await settle(page);
}
