// The notifications panel against a mocked API: opening an item marks it read and goes to its request, "Mark all
// read" and "Clear" update the panel and the badge, and Escape closes it.
import { expect, test, type Page } from '@playwright/test';
import { sampleRequestId } from '../visual/leave-fixtures';
import { sampleNotifications } from '../visual/notification-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const SICK_LEAVE = sampleRequestId('R-1052');

/** Sara's notifications on a server that remembers what was read and cleared. */
async function openPanel(page: Page): Promise<string[]> {
  let items = sampleNotifications('manager').items;
  const writes: string[] = [];
  await mockApi(page, 'manager');
  await page.route(
    (url) => url.pathname.startsWith('/api/notifications'),
    (route) => {
      const { pathname } = new URL(route.request().url());
      const method = route.request().method();
      if (method === 'GET') {
        const unread = items.filter((item) => !item.read).length;
        return route.fulfill({ json: pathname.endsWith('unread-count') ? { unread } : { items } });
      }
      writes.push(`${method} ${pathname}`);
      if (method === 'DELETE') items = [];
      if (pathname.endsWith('/restore')) items = sampleNotifications('manager').items;
      items = items.map((item) =>
        pathname.endsWith('read-all') || pathname.includes(item.id)
          ? { ...item, read: true }
          : item,
      );
      return route.fulfill({ status: 204 });
    },
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await panelOf(page).getByText('New request from Mahmoud Hassan: sick leave').waitFor();
  return writes;
}

const panelOf = (page: Page) => page.getByRole('dialog', { name: 'Notifications' });

test('opening a notification marks it read and goes to its request', async ({ page }) => {
  const writes = await openPanel(page);
  await panelOf(page).getByText('New request from Mahmoud Hassan: sick leave').click();
  await expect(page).toHaveURL(new RegExp(`/approvals/${SICK_LEAVE}$`));
  await expect(panelOf(page)).toBeHidden();
  expect(writes).toEqual([
    `POST /api/notifications/${sampleNotifications('manager').items[0]?.id ?? ''}/read`,
  ]);
});

test('marking all as read removes the dots and the badge', async ({ page }) => {
  await openPanel(page);
  await expect(panelOf(page).getByRole('img', { name: 'Unread' })).toHaveCount(3);
  await panelOf(page).getByRole('button', { name: 'Mark all read' }).click();
  await expect(panelOf(page).getByRole('img', { name: 'Unread' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});

test('clearing leaves the empty state, and Undo brings them back', async ({ page }) => {
  await openPanel(page);
  await panelOf(page).getByRole('button', { name: 'Clear' }).click();
  await expect(panelOf(page).getByText("You're all caught up")).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await expect(
    panelOf(page).getByText('New request from Mahmoud Hassan: sick leave'),
  ).toBeVisible();
});

test('opening a request from the Approvals list asks for the bell count again', async ({
  page,
}) => {
  let unread = 1;
  await mockApi(page, 'manager');
  await page.route('**/api/notifications/unread-count', (route) =>
    route.fulfill({ json: { unread } }),
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/approvals');
  await expect(page.getByRole('button', { name: 'Notifications: 1' })).toBeVisible();
  // The server marks the request's notices read when it is opened.
  unread = 0;
  await page
    .getByRole('link', { name: /Mahmoud Hassan/ })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/approvals/${SICK_LEAVE}$`));
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});
