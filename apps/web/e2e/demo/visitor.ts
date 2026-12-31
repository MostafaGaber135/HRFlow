// A visitor of the public demo: one click in, every page their role can reach, and everything that opens on a page.
import type { Locator, Page, Request } from '@playwright/test';
import type { Language } from './words';

export type DemoRole = 'owner' | 'manager' | 'employee';

export const ROLE_BUTTON: Record<DemoRole, Record<Language, string>> = {
  owner: { ar: 'المالك', en: 'Owner' },
  manager: { ar: 'المدير', en: 'Manager' },
  employee: { ar: 'الموظف', en: 'Employee' },
};
const SWITCH_NAME = { ar: 'العربية', en: 'English' };
const ROUND_MS = 40;
const QUIET_ROUNDS = 3;
/** A page that is not ready by then never will be; the error says what it was waiting for. */
const READY_WITHIN_MS = 30_000;
const ID = /[0-9a-f]{8}-[0-9a-f-]{27}/g;
/** Pages of one kind (requests, payslips, runs) are opened this many times. */
const OF_A_KIND = 2;
/** Leaves the page's language, theme or account, or changes what the next page shows. */
const LEAVE_ALONE =
  /^(العربية|English|Exit|خروج|Sign out|تسجيل الخروج|Dark mode|Light mode|الوضع .*|Check (in|out)|تسجيل (حضور|انصراف|الحضور|الانصراف)|Approve|موافقة|اعتماد|Reject|رفض|.*(PDF|Excel).*|Download.*|تنزيل.*|تحميل.*)$/;

export async function chooseLanguage(page: Page, language: Language): Promise<void> {
  // The profile page has a second one.
  await page.getByRole('radio', { name: SWITCH_NAME[language] }).first().click();
  await page.locator(`html[lang=${language}]`).waitFor();
}

export async function enter(page: Page, role: DemoRole, language: Language): Promise<void> {
  watchRequests(page);
  await page.goto('/login');
  await chooseLanguage(page, language);
  await page.getByRole('button', { name: ROLE_BUTTON[role][language], exact: true }).click();
  await page.locator('#main').waitFor();
  await ready(page);
}

/** Whose session it is: the name on the account button, in the language on screen. */
export const personOf = (page: Page) =>
  page.locator('header button[aria-haspopup=menu]').last().getAttribute('aria-label');

/** Questions to the API, and the code of a page opened for the first time: until it is here, the old page still shows.
 * Not the PDF viewer's worker: it loads outside the page, and the browser never says that it has arrived. */
const NEEDED = /\/api\/|\/assets\/(?!pdf\.worker)/;
/** Those that have no answer yet, per page. */
const waitingFor = new WeakMap<Page, Set<Request>>();

function watchRequests(page: Page): void {
  const waiting = new Set<Request>();
  waitingFor.set(page, waiting);
  page.on('request', (request) => {
    if (NEEDED.test(request.url())) waiting.add(request);
  });
  for (const event of ['requestfinished', 'requestfailed'] as const)
    page.on(event as 'requestfinished', (request) => waiting.delete(request));
}

/** Loaded: nothing on its way for a moment, and no grey placeholder left. */
export async function ready(page: Page): Promise<void> {
  const busy = page.locator('#main [aria-busy=true]');
  const deadline = Date.now() + READY_WITHIN_MS;
  for (let quiet = 0; quiet < QUIET_ROUNDS;) {
    await page.waitForTimeout(ROUND_MS);
    const waiting = [...(waitingFor.get(page) ?? [])].map((request) => request.url());
    const placeholders = await busy.count();
    quiet = waiting.length === 0 && placeholders === 0 ? quiet + 1 : 0;
    if (quiet === 0 && Date.now() > deadline)
      throw new Error(
        `${page.url()} was not ready after ${String(READY_WITHIN_MS / 1000)} s. Still waiting for: ` +
          [...waiting, `${String(placeholders)} grey placeholders`].join(', '),
      );
  }
}

/** Moves inside the app, as a click would: a reload would ask for the session again. */
async function open(page: Page, path: string): Promise<void> {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await ready(page);
}

/** The month before this one, which the demo always has a payslip for. */
function lastMonth(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
}

const linksOn = (page: Page) =>
  page
    .locator('a[href^="/"]')
    .evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLAnchorElement).href).pathname),
    );

/** Visits every page linked from another, starting where the role lands; `look` sees each once it has loaded. */
export async function visitEveryPage(
  page: Page,
  look: (path: string) => Promise<void>,
): Promise<string[]> {
  const waiting = [
    new URL(page.url()).pathname,
    '/profile',
    '/my-month',
    `/my-month?month=${lastMonth()}`,
  ];
  const seen = new Set<string>();
  const kinds = new Map<string, number>();
  while (waiting.length > 0) {
    const path = waiting.shift() ?? '';
    const kind = path.replace(ID, ':id').replace(/\?.*/, '?');
    const count = kinds.get(kind) ?? 0;
    if (seen.has(path) || count >= (kind === path ? 1 : OF_A_KIND)) continue;
    seen.add(path);
    kinds.set(kind, count + 1);
    await open(page, path);
    // Before looking around: what opens on a page may hide its links.
    waiting.push(...(await linksOn(page)));
    await look(path);
  }
  return [...kinds.keys()];
}

/** What can be pressed: everything outside tables, and the first row of each, whose other rows are alike. */
function openers(page: Page): Locator {
  const kinds = 'button:enabled, [role=tab], [role=combobox], summary';
  return page
    .locator(`header, #main`)
    .locator(kinds)
    .filter({ visible: true })
    .and(page.locator(`:not(tbody tr:nth-child(n+2) *)`));
}

async function press(page: Page, target: Locator): Promise<void> {
  // Something may have moved or closed since it was listed; the next round lists again.
  await target.click({ timeout: 5_000 }).catch(() => undefined);
  await ready(page);
}

async function closeLayers(page: Page): Promise<void> {
  for (let tries = 0; tries < 3 && (await layer(page).count()) > 0; tries += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
}

const pathOf = (address: string) => new URL(address).pathname + new URL(address).search;

/** Presses everything that opens a tab, a menu, a dialog or a list, and closes it again; `look` sees each one open. */
export async function openEverything(page: Page, look: (name: string) => Promise<void>) {
  const address = page.url();
  const pressed = new Set<string>();
  for (;;) {
    const names = await openers(page).evaluateAll((elements) =>
      elements.map(
        (element, index) =>
          `${String(index)}|${element.getAttribute('aria-label') ?? element.textContent}`,
      ),
    );
    const next = names.find((entry) => {
      const name = entry.slice(entry.indexOf('|') + 1).trim();
      return !LEAVE_ALONE.test(name) && !pressed.has(name.replace(/\d+/g, '#'));
    });
    if (next === undefined) return;
    const name = next.slice(next.indexOf('|') + 1).trim();
    pressed.add(name.replace(/\d+/g, '#'));
    const opener = openers(page).nth(Number(next.slice(0, next.indexOf('|'))));
    await press(page, opener);
    await look(name);
    const items = page.getByRole('menuitem').filter({ visible: true });
    const count = await items.count();
    for (let index = 0; index < count; index += 1) {
      if ((await items.count()) === 0) await press(page, opener);
      const item = items.nth(index);
      const itemName = (await item.textContent())?.trim() ?? '';
      if (LEAVE_ALONE.test(itemName)) continue;
      await press(page, item);
      await look(`${name} > ${itemName}`);
      await closeLayers(page);
      if (page.url() !== address) await open(page, pathOf(address));
    }
    await closeLayers(page);
    if (page.url() !== address) await open(page, pathOf(address));
  }
}

const layer = (page: Page) =>
  page
    .locator('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')
    .filter({ visible: true });
