// The splash: there before React and before any answer from the server, in the right language and theme, never with
// a scrollbar, and gone as soon as the first page is ready. Also the tab's title and icons.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 360, height: 640 },
  { width: 320, height: 640 },
] as const;
const DARK_BACKGROUND = 'rgb(11, 16, 32)';

/** Scripts of the app never arrive, so only index.html itself is on screen. */
async function withoutApp(page: Page): Promise<void> {
  await page.route(/\/src\/main\.tsx|\/@vite\/|\/@react-refresh/, () => undefined);
}

for (const locale of ['ar', 'en'] as const)
  for (const viewport of VIEWPORTS)
    test(`fits ${String(viewport.width)}x${String(viewport.height)} without the app (${locale})`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await prepareApp(page, { locale, theme: 'dark', reference: 'prototype' });
      await withoutApp(page);
      await page.goto('/login', { waitUntil: 'commit' });
      const mark = page.locator('.splash-mark');
      await expect(mark).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
      await expect(page.locator('.splash')).toHaveCSS('background-color', DARK_BACKGROUND);
      const overflow = await page.evaluate(() => [
        document.documentElement.scrollHeight - window.innerHeight,
        document.documentElement.scrollWidth - window.innerWidth,
      ]);
      expect(Math.max(...overflow)).toBeLessThanOrEqual(0);
      const box = await mark.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo(viewport.width / 2, 0);
    });

test('stays while the session is checked and leaves once the page is there', async ({ page }) => {
  await mockApi(page);
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/auth/refresh', async (route) => {
    await answered;
    await route.fulfill({ status: 401, json: { error: 'x', code: 'UNAUTHENTICATED' } });
  });
  await page.goto('/login');
  await expect(page.locator('.splash').first()).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);
  answer();
  await expect(page.locator('form')).toBeVisible();
  await expect(page.locator('.splash')).toHaveCount(0);
});

test('stands still for people who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await withoutApp(page);
  await page.goto('/login', { waitUntil: 'commit' });
  await expect(page.locator('.splash-mark')).toBeVisible();
  const moving = await page.evaluate(
    () => document.getAnimations().filter((animation) => animation.playState === 'running').length,
  );
  expect(moving).toBe(0);
});

test('the browser’s language decides until somebody chooses', async ({ browser, baseURL }) => {
  for (const [language, dir, title] of [
    ['ar-EG', 'rtl', 'تسجيل الدخول · HRFlow'],
    ['de-DE', 'ltr', 'Sign in · HRFlow'],
  ] as const) {
    const context = await browser.newContext({ baseURL, locale: language });
    const page = await context.newPage();
    await mockApi(page);
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('dir', dir);
    await expect(page).toHaveTitle(title);
    expect(await page.evaluate(() => localStorage.getItem('hrflow.locale'))).toBeNull();
    await context.close();
  }
});

test('every page names itself in the tab, and the icons exist', async ({ page, request }) => {
  await prepareApp(page, { locale: 'en', theme: 'light', reference: 'prototype' });
  await mockApi(page, 'admin', { locale: 'en' });
  for (const [path, title] of [
    ['/dashboard', 'Dashboard'],
    ['/admin/settings', 'Company settings'],
    ['/reports', 'Reports'],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} · HRFlow`);
  }
  for (const [file, type] of [
    ['/favicon.svg', 'image/svg+xml'],
    ['/favicon.ico', 'image/'],
    ['/apple-touch-icon.png', 'image/png'],
    ['/icon-512.png', 'image/png'],
    ['/site.webmanifest', 'manifest'],
  ] as const)
    expect((await request.get(file)).headers()['content-type'], file).toContain(type);
});
