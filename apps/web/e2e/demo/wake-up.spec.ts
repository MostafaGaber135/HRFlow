// A visitor arrives while the server is asleep, or does not answer at all: the normal splash and nothing else until the
// page opens, or after a silent minute a message with "Try again". In both languages, on phones and on a desktop. Only
// the answers of the sleeping host are made up; the rest is the real demo server.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { chooseLanguage, enter, ready } from './visitor';

const WORDS = {
  ar: { title: 'تعذّر الاتصال بالخادم', retry: 'إعادة المحاولة' },
  en: { title: "Couldn't reach the server", retry: 'Try again' },
} as const;
const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
];
const HOST_ANSWERS = [
  { status: 502, contentType: 'text/html', body: '<h1>Bad gateway</h1>' },
  { status: 200, contentType: 'text/html', body: '<!doctype html><title>Starting</title>' },
  { status: 200, contentType: 'application/json', body: '{"status":"starting"}' },
];
/** How long the server takes to start: well over the 300 ms after which a later page gets a splash of its own. */
const SERVER_START_MS = 2_500;
/** For the app to load again and ask who is signed in, beside other tests on a slow computer. */
const APP_START = { timeout: 30_000 };
const PROBE = '/api/demo';

/** The host is asleep until `awake`: the first question hangs, the next ones get its own answers. */
async function asleep(page: Page) {
  const host = { awake: false, questions: 0, early: [] as string[] };
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (host.awake) return route.continue();
    if (pathname !== PROBE) host.early.push(pathname);
    host.questions += 1;
    if (host.questions === 1) return;
    await route.fulfill(HOST_ANSWERS[host.questions % HOST_ANSWERS.length]);
  });
  return host;
}

/** Looks in every frame at what is drawn over the page, from the first one on; returns each state once, in order. */
async function watchCovers(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const splashes = [...document.querySelectorAll('.splash')].map((splash) =>
        splash.closest('#boot-splash') ? 'splash of index.html' : 'another splash',
      );
      const others = document.querySelectorAll('[role=alertdialog], [role=dialog], [role=alert]');
      const buttons = document.querySelectorAll('[data-demo-row] button').length;
      const page = document.querySelector('form') ? [`page, ${String(buttons)} buttons`] : [];
      const now = [...splashes, ...[...others].map(({ role }) => role), ...page].join(' + ');
      if (now && now !== seen.at(-1)) seen.push(now);
      requestAnimationFrame(look);
    };
    look();
  });
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

async function fits(page: Page): Promise<void> {
  const inside = await page.getByRole('main').evaluate((message) => {
    const parts = [...message.querySelectorAll('h1, p, button')].map((part) =>
      part.getBoundingClientRect(),
    );
    return {
      sideways: message.scrollWidth <= message.clientWidth,
      parts: parts.every(
        ({ left, right, top, bottom }) =>
          left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight,
      ),
    };
  });
  expect(inside).toEqual({ sideways: true, parts: true });
}

for (const language of ['ar', 'en'] as const) {
  test(`one splash while the server starts, then the whole page, in ${language}`, async ({
    page,
  }) => {
    await page.goto('/login');
    await chooseLanguage(page, language);
    let start = () => {};
    const started = new Promise<void>((resolve) => {
      start = resolve;
    });
    await page.route('**/api/**', async (route) => {
      await started;
      await route.continue();
    });
    const seen = await watchCovers(page);
    await page.reload({ waitUntil: 'commit' });
    await page.waitForTimeout(SERVER_START_MS);
    expect(await seen()).toEqual(['splash of index.html']);
    start();
    await expect(page.locator('form')).toBeVisible(APP_START);
    await expect(page.locator('.splash')).toHaveCount(0);
    await expect
      .poll(seen)
      .toEqual([
        'splash of index.html',
        'splash of index.html + page, 3 buttons',
        'page, 3 buttons',
      ]);
  });

  test(`a server that stays silent, in ${language}`, async ({ page }) => {
    const words = WORDS[language];
    await page.goto('/login');
    await chooseLanguage(page, language);
    await page.clock.install();
    const host = await asleep(page);
    await page.reload();
    // In steps, so that the host's answers, which take real time, arrive between them.
    for (let second = 0; second < 56; second += 2) await page.clock.runFor(2_000);
    await expect(page.locator('#boot-splash .splash')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.clock.runFor(5_000);
    await expect(page.getByRole('heading', { name: words.title })).toBeVisible();
    await expect(page.getByRole('alert')).not.toContainText(/demo|free|تجريب|مجاني/i);
    await expect(page.locator('#boot-splash')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
    // The hanging question was cut and others followed; nothing else was sent to a server that may be asleep.
    expect(host.questions).toBeGreaterThan(5);
    expect(host.early).toEqual([]);
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await fits(page);
    }
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }

    const asked = host.questions;
    await page.clock.runFor(120_000);
    expect(host.questions).toBe(asked);
    host.awake = true;
    await page.getByRole('button', { name: words.retry }).click();
    await page.clock.resume();
    await expect(page.locator('[data-demo-row] button')).toHaveCount(3, APP_START);
    await expect(page.locator('.splash')).toHaveCount(0);
    await page.locator('[data-demo-row] button').first().click();
    await expect(page.locator('#main')).toBeVisible();
  });
}

test('a server that falls asleep later: only the page itself waits', async ({ page }) => {
  await page.clock.install();
  await enter(page, 'owner', 'en');
  let wake = () => {};
  const awake = new Promise<void>((resolve) => {
    wake = resolve;
  });
  const asked: string[] = [];
  await page.route('**/api/**', async (route) => {
    asked.push(new URL(route.request().url()).pathname);
    await awake;
    await route.continue();
  });
  // Longer than the app trusts a quiet server (lib/wake-up.ts).
  await page.clock.fastForward('11:00');
  await page.getByRole('link', { name: 'Employees' }).first().click();
  await expect(page.locator('#main [aria-busy=true]').first()).toBeVisible();
  await page.clock.runFor(5_000);
  await expect(page.locator('#main [aria-busy=true]').first()).toBeVisible();
  await expect(page.locator('.splash, [role=alertdialog], [role=dialog]')).toHaveCount(0);
  expect(new Set(asked)).toEqual(new Set([PROBE]));
  wake();
  await ready(page);
  await expect(page.locator('#main tbody tr').first()).toBeVisible();
});

test('without e-mail there is no sign-up and no "Forgot password?"', async ({ page }) => {
  await page.goto('/login');
  await chooseLanguage(page, 'en');
  await expect(page.locator('[data-demo-row] button')).toHaveCount(3);
  await expect(page.locator('a[href="/signup"], a[href="/forgot-password"]')).toHaveCount(0);
  for (const path of [
    '/signup',
    '/forgot-password',
    '/accept-invite#x',
    '/reset-password',
    '/not-me',
  ]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
  }
});
