// The profile page against a mocked API: details, picture, preferences, password, address and devices.
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_CODE } from '../visual/account-fixtures';
import { typeCode } from '../visual/account-steps';
import { WRONG_PASSWORD } from '../visual/profile-fixtures';
import { choosePicture, openProfileStep } from '../visual/profile-steps';
import { mockApi } from '../visual/screen-fixtures';

interface Sent {
  call: string;
  body: string | null;
}

/** Every change sent to the server, in order, without the language saved on first sign-in or the code screen's
 *  question whether its e-mail went out (a read). */
function changesOf(page: Page): Sent[] {
  const changes: Sent[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    const mine = request.method() !== 'GET' && !/refresh|sign-in|code-mail/.test(pathname);
    const firstLanguage = request.postData() === '{"locale":"en"}';
    if (pathname.startsWith('/api/') && mine && !firstLanguage)
      changes.push({ call: `${request.method()} ${pathname.slice(4)}`, body: request.postData() });
  });
  return changes;
}
const bodyOf = (sent: Sent | undefined) => JSON.parse(sent?.body ?? 'null') as unknown;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('hrflow.locale')) localStorage.setItem('hrflow.locale', 'en');
  });
});

test('opens from the avatar menu and shows what the admin manages as facts', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/home');
  await page.getByRole('button', { name: 'Account: Ahmed Mohamed' }).click();
  await page.getByRole('menuitem', { name: 'My profile' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page).toHaveTitle('My profile · HRFlow');
  for (const fact of ['EMP-0007', 'Software engineer', 'Engineering', 'Sara Ali', /Mar/])
    await expect(page.getByRole('definition').filter({ hasText: fact })).toBeVisible();
  await expect(page.locator('input')).toHaveCount(4);
});

test('a new name shows everywhere at once, a wrong phone is refused', async ({ page }) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  const save = page.getByRole('button', { name: 'Save changes' });
  await expect(save).toBeDisabled();
  await page.getByLabel('Mobile').fill('12');
  await save.click();
  await expect(page.getByLabel('Mobile')).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByText('Enter a valid mobile number for Egypt, like 010 01234567.'),
  ).toBeVisible();
  expect(changes).toEqual([]);
  await page.getByLabel('Mobile').fill('01100000009');
  await page.locator('input[name=nameEn]').fill('Ahmed M. Salem');
  await save.click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await expect(page.locator('[data-slot=sidebar]')).toContainText('Ahmed M. Salem');
  expect(changes.map(({ call }) => call)).toEqual(['PATCH /me']);
  expect(bodyOf(changes[0])).toMatchObject({ phone: '+201100000009' });
});

test('BUG-B1 an empty English name shows an error under the field and saves nothing', async ({
  page,
}) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  const name = page.locator('input[name=nameEn]');
  const save = page.locator('form', { has: name }).getByRole('button', { name: 'Save' });
  for (const empty of ['', '   ']) {
    await name.fill(empty);
    await save.click();
    await expect(page.getByText('Enter your name in English')).toBeVisible();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toHaveValue(empty);
  }
  await expect(page.getByText('Profile saved')).toHaveCount(0);
  expect(changes).toEqual([]);
  await name.fill('Ahmed Salem');
  await save.click();
  await expect(page.getByText('Profile saved')).toBeVisible();
});

test('the phone follows the chosen country and is stored in international form', async ({
  page,
}) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  const country = page.getByRole('combobox', { name: /^Country code/ });
  await expect(country).toHaveAccessibleName('Country code: Egypt +20');
  await expect(country).toHaveText('+20');
  await country.click();
  await page.getByRole('combobox', { name: 'Search countries' }).fill('saudi');
  await page.getByRole('option', { name: /Saudi Arabia/ }).click();
  await expect(country).toHaveText('+966');
  await page.getByLabel('Mobile').fill('0101234567');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    page.getByText(/^Enter a valid mobile number for Saudi Arabia, like 05/),
  ).toBeVisible();
  await page.getByLabel('Mobile').fill('0500000001');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  expect(bodyOf(changes[0])).toMatchObject({ phone: '+966500000001' });
  await page.getByLabel('Mobile').fill('+20 100 000 0001');
  await expect(country).toHaveText('+20');
});

test('the phone error is in Arabic on the Arabic page', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hrflow.locale', 'ar');
  });
  await mockApi(page, 'employee');
  await openProfileStep(page, 'page');
  await page.getByLabel('رقم الموبايل').fill('0220000001');
  await page.getByRole('button', { name: 'حفظ التغييرات' }).click();
  await expect(page.getByText('أدخل رقم موبايل صحيحًا في مصر، مثل 010 01234567.')).toBeVisible();
});

test('a picture is cropped here, uploaded, and can be removed', async ({ page }) => {
  await mockApi(page, 'employee', { picture: true });
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  await expect(page.locator('[data-slot=sidebar] img[src^=data]')).toHaveCount(1);
  await expect(page.locator('header img[src^=data]')).toHaveCount(1);
  await choosePicture(page);
  const picture = page.getByRole('application').locator('img');
  const left = () => picture.evaluate((image) => image.style.left);
  expect(await left()).toBe('-25%');
  await page.getByRole('application').press('ArrowRight');
  expect(await left()).toBe('-20%');
  for (let step = 0; step < 10; step += 1) await page.getByRole('application').press('ArrowRight');
  expect(await left()).toBe('0%');
  await page.getByRole('button', { name: 'Save picture' }).click();
  await expect(page.getByText('Picture saved')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Picture removed')).toBeVisible();
  expect(changes.map(({ call }) => call)).toEqual(['POST /me/avatar', 'DELETE /me/avatar']);
});

test('a file that is not a picture is refused before it is sent', async ({ page }) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  for (const mimeType of ['text/plain', 'image/png'])
    await page
      .getByTestId('picture-file')
      .setInputFiles({ name: 'me.png', mimeType, buffer: Buffer.from('not a picture') });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/JPG, PNG or WebP/).nth(1)).toBeVisible();
  expect(changes).toEqual([]);
});

test('language, theme and notifications count at once', async ({ page }) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('switch', { name: /Leave requests to review/ })).toHaveCount(0);
  await page.getByRole('switch', { name: 'Check-in reminder · Email' }).click();
  await expect.poll(() => changes.length).toBe(1);
  await expect(page.getByText('Choice saved')).toBeVisible();
  expect(bodyOf(changes[0])).toMatchObject({
    notifications: { attendanceReminder: { inApp: true, email: false } },
  });
  await page.locator('#main').getByRole('radio', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect.poll(() => changes.length).toBe(2);
  expect(bodyOf(changes[1])).toEqual({ locale: 'ar' });
});

test('changing the password needs the current one and a code from the mailbox', async ({
  page,
}) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'password');
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name=currentPassword]').fill(WRONG_PASSWORD);
  await dialog.locator('input[name=newPassword]').fill('A-brand-new-passw0rd');
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toContainText('current password is incorrect');
  await dialog.locator('input[name=currentPassword]').fill('my-current-password');
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toContainText("We sent a 6-digit code to your account's email address");
  expect(changes.map(({ call }) => call)).toEqual(['POST /auth/step-up', 'POST /auth/step-up']);
  await typeCode(page, SAMPLE_CODE);
  await expect(page.getByText('Your other devices were signed out.')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(bodyOf(changes[2])).toMatchObject({
    currentPassword: 'my-current-password',
    newPassword: 'A-brand-new-passw0rd',
    stepUp: { code: SAMPLE_CODE },
  });
});

test('a new address counts after its code', async ({ page }) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'email-code');
  await expect(page.getByRole('dialog')).toContainText('ahmed.new@nile-tech.example');
  await typeCode(page, SAMPLE_CODE);
  await expect(page.getByText('Email changed')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(changes.map(({ call }) => call)).toEqual([
    'POST /auth/step-up',
    'POST /me/email',
    'POST /me/email/verify',
  ]);
  expect(bodyOf(changes[1])).toMatchObject({ stepUp: { code: SAMPLE_CODE } });
});

/** The password, then the code, in the step-up drawer that is open. */
async function confirmWithCode(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name=currentPassword]').fill('my-current-password');
  await dialog.locator('button[type=submit]').click();
  await typeCode(page, SAMPLE_CODE);
}

test('lists the devices and signs the others out with a code', async ({ page }) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  const devices = page.locator('#main section').last().getByRole('listitem');
  await expect(devices).toHaveText([
    /Chrome on Windows.*signed in \W?14\W* Dec \W?08:40\W* AM.*Active now.*This device/,
    /Safari on iPhone.*signed in \W?10\W* Dec \W?10:00\W* AM.*Last active \W?13\W* Dec.*05:20\W* PM.*Sign out/,
  ]);
  await expect(devices.first().getByRole('button')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out of other devices' }).click();
  await confirmWithCode(page);
  await expect(page.getByText('Other devices were signed out')).toBeVisible();
  expect(changes.map(({ call }) => call)).toEqual([
    'POST /auth/step-up',
    'POST /auth/sessions/sign-out-others',
  ]);
  expect(bodyOf(changes[0])).toMatchObject({ action: 'sign_out_others' });
});

test('BUG-B4 a new session appears by itself, and no two sessions read alike', async ({ page }) => {
  await mockApi(page, 'employee');
  const session = (id: number) => ({
    id: `00000000-0000-4000-8000-0000000000b${String(id)}`,
    device: { browser: 'Chrome', system: 'Windows', phone: false },
    current: id === 1,
    startedAt: '2026-12-22T02:12:00.000Z',
    lastUsedAt: '2026-12-22T02:12:00.000Z',
  });
  let count = 1;
  await page.route('**/api/auth/sessions', (route) =>
    route.fulfill({ json: { items: [1, 2, 3].slice(0, count).map(session) } }),
  );
  await openProfileStep(page, 'page');
  const labels = page.locator('#main section').last().getByRole('listitem').locator('b');
  await expect(labels).toHaveCount(1);
  count = 3;
  // Nothing is clicked or reloaded: the open page asks again by itself.
  await expect(labels).toHaveCount(3, { timeout: 15_000 });
  const texts = await labels.allTextContents();
  expect(new Set(texts).size).toBe(3);
  for (const text of texts)
    expect(text).toMatch(/Chrome on Windows.*signed in \W?22\W* Dec \W?04:12\W* AM/);
});

test('signs one other device out with a code', async ({ page }) => {
  await mockApi(page, 'employee');
  const changes = changesOf(page);
  await openProfileStep(page, 'page');
  await page.getByRole('button', { name: /^Sign out .*Safari on iPhone.*10\W* Dec/ }).click();
  await expect(page.getByRole('dialog')).toContainText(/Sign out .*Safari on iPhone.*10\W* Dec/);
  await confirmWithCode(page);
  await expect(page.getByText('Device signed out')).toBeVisible();
  expect(changes.map(({ call }) => call)).toEqual([
    'POST /auth/step-up',
    'POST /auth/sessions/00000000-0000-4000-8000-0000000000a2/sign-out',
  ]);
  expect(bodyOf(changes[0])).toMatchObject({ action: 'sign_out_device' });
});

test('the link in notice e-mails opens the notification switches', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/profile#notifications');
  const table = page.locator('table#notifications');
  await expect(table).toBeInViewport();
  await expect(table.getByRole('switch').first()).toBeVisible();
});
