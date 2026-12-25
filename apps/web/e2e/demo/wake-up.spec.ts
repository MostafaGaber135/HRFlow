// A visitor arrives while the free server is asleep: the wake-up screen in both languages, on phones and on a desktop,
// and what comes after it. Only the answers of the sleeping host are made up; the rest is the real demo server.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { chooseLanguage } from './visitor';

const WORDS = {
  ar: {
    waking: 'جارٍ تشغيل النسخة التجريبية',
    stuck: 'لم تعمل النسخة التجريبية',
    retry: 'إعادة المحاولة',
  },
  en: { waking: 'Starting the demo', stuck: "The demo didn't start", retry: 'Try again' },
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
  { status: 200, json: { enabled: true, ready: false, accountMail: false } },
];

/** The host is asleep until `wake()`: the first question hangs, the next ones get its own answers. */
async function asleep(page: Page) {
  const host = { awake: false, questions: 0, early: [] as string[] };
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (host.awake) return route.continue();
    if (pathname !== '/api/demo') host.early.push(pathname);
    host.questions += 1;
    if (host.questions === 1) return;
    await route.fulfill(HOST_ANSWERS[host.questions % HOST_ANSWERS.length]);
  });
  return host;
}

async function fits(page: Page): Promise<void> {
  const inside = await page.getByRole('alertdialog').evaluate((dialog) => {
    const parts = [...dialog.querySelectorAll('h2, p, button')].map((part) =>
      part.getBoundingClientRect(),
    );
    return {
      sideways: dialog.scrollWidth <= dialog.clientWidth,
      parts: parts.every(({ left, right }) => left >= 0 && right <= innerWidth),
    };
  });
  expect(inside).toEqual({ sideways: true, parts: true });
}

for (const language of ['ar', 'en'] as const)
  test(`the wake-up screen in ${language}`, async ({ page }) => {
    const words = WORDS[language];
    await page.goto('/login');
    await chooseLanguage(page, language);
    await page.clock.install();
    const host = await asleep(page);
    await page.reload();
    await page.clock.runFor(2_000);
    const screen = page.getByRole('alertdialog', { name: words.waking });
    await expect(screen).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
    await expect(screen).toHaveAccessibleDescription(/\S{3}/);
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await fits(page);
    }
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect(
        (await new AxeBuilder({ page }).include('[role=alertdialog]').analyze()).violations,
      ).toEqual([]);
    }

    // The hanging question was cut and others followed, until the time is up.
    for (
      let second = 0;
      second < 320 && !(await page.getByText(words.stuck).isVisible());
      second += 5
    )
      await page.clock.runFor(5_000);
    await expect(page.getByRole('alertdialog', { name: words.stuck })).toBeVisible();
    expect(host.questions).toBeGreaterThan(20);
    expect(host.early).toEqual([]);
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await fits(page);
    }
    const retry = page.getByRole('button', { name: words.retry });
    await expect(retry).toBeInViewport();

    host.awake = true;
    await retry.click();
    await page.clock.resume();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('[data-demo-row] button')).toHaveCount(3);
    await page.locator('[data-demo-row] button').first().click();
    await expect(page.locator('#main')).toBeVisible();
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
