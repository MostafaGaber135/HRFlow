// A request's file opens in a viewer (preview, new tab, download) from My requests, Approvals and the request
// page. It is fetched through the API with the session, and opening it does not open the row's request.
import { expect, test, type Page } from '@playwright/test';
import { sampleRequestId } from '../visual/leave-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { PDF_OPENS } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const FILE = 'medical-report.pdf';

/** Opens the viewer from the first file link and checks the preview, the request and both actions. */
async function openAndCheck(page: Page, requestId: string): Promise<void> {
  const fetched = page.waitForRequest((request) =>
    request.url().endsWith(`/api/leave/requests/${requestId}/attachment`),
  );
  const before = page.url();
  await page
    .getByRole('button', { name: `Open ${FILE}` })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: FILE });
  await expect(dialog).toBeVisible();
  expect((await fetched).headers().authorization).toMatch(/^Bearer /);
  await expect(dialog.getByRole('img', { name: 'Page 1 of 1' })).toBeVisible(PDF_OPENS);
  expect(page.url()).toBe(before);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe(FILE);
  // Only what is opened is checked. A real tab with a PDF takes the focus, and headless Chromium closes it by itself or
  // turns it into a download, which made this test fail now and then.
  await page.evaluate(() => {
    const opened: unknown[] = [];
    Object.assign(window, { opened });
    window.open = (url) => {
      opened.push(url);
      return null;
    };
  });
  await dialog.getByRole('button', { name: 'Open in a new tab' }).click();
  expect(await page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([
    expect.stringMatching(/^blob:/),
  ]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  test.slow();
  await prepareApp(page, EN_LIGHT);
});

test('from My requests, without opening the request', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/requests');
  await openAndCheck(page, sampleRequestId('R-1038'));
  await expect(page).toHaveURL(/\/requests$/);
});

test('from Approvals', async ({ page }) => {
  await mockApi(page, 'manager');
  await page.goto('/approvals');
  await openAndCheck(page, sampleRequestId('R-1052'));
});

test('from the request page', async ({ page }) => {
  await mockApi(page, 'manager');
  await page.goto(`/approvals/${sampleRequestId('R-1052')}`);
  await openAndCheck(page, sampleRequestId('R-1052'));
});

test('a file that cannot be fetched says so and offers to try again', async ({ page }) => {
  await mockApi(page, 'manager');
  await page.route('**/attachment', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not found.', code: 'NOT_FOUND' } }),
  );
  await page.goto(`/requests/${sampleRequestId('R-1052')}`);
  await page.getByRole('button', { name: `Open ${FILE}` }).click();
  await expect(page.getByRole('alert')).toContainText("Couldn't open the file");
  await expect(
    page.getByRole('button', { name: 'Try again' }).or(page.getByRole('button', { name: 'Retry' })),
  ).toBeVisible();
});
