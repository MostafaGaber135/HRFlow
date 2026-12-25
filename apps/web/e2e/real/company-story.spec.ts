// One company from sign-up to the first approved leave, as its admin and its first employee live it, and the proof
// that another company sees nothing of it.
import { expect, type Page } from '@playwright/test';
import {
  acceptInvite,
  FAR_AWAY,
  mailWith,
  newAccount,
  OFFICE,
  pickSearched,
  signIn,
  signOut,
  signUp,
  speakEnglish,
  SUBJECTS,
  test,
  type Account,
} from './support';

const PDF = { name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n') };
const SICK_DAYS = 3;

/** Sick leave always needs a medical report now (Law 14 of 2025), so only the office is set here. */
async function placeOffice(page: Page): Promise<void> {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation(OFFICE);
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page.getByRole('region', { name: /Office location map/ })).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
}

async function addEmployee(page: Page, email: string): Promise<void> {
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await drawer.getByRole('textbox', { name: 'Full name (Arabic)' }).fill('منى إبراهيم');
  await drawer.getByRole('textbox', { name: 'Email' }).fill(email);
  await pickSearched(page, 'Department', 'Sales');
  await expect(drawer.getByRole('combobox', { name: 'Department', exact: true })).toHaveText(
    'Sales',
  );
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(page.getByText(/An invite was sent/)).toBeVisible();
}

async function checkInAtOffice(page: Page): Promise<void> {
  await page.context().setGeolocation(FAR_AWAY);
  await page.goto('/home');
  await expect(page.getByText('Move closer to the office to check in')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check in', exact: true })).toBeDisabled();
  await page.context().setGeolocation(OFFICE);
  await page.reload();
  await page.getByRole('button', { name: 'Check in', exact: true }).click();
  const checkedIn = page.getByText('Checked in', { exact: true });
  // On a weekend or a public holiday the page asks first.
  const anyway = page.getByRole('button', { name: 'Check in anyway' });
  await expect(checkedIn.or(anyway).first()).toBeVisible();
  if (await anyway.isVisible()) await anyway.click();
  await expect(checkedIn).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Check out', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm check-out' }).click();
  await expect(page.getByRole('button', { name: 'Done for today' })).toBeVisible();
}

/** The first working days of next month: in the future whatever day the test runs. */
async function requestSickLeave(page: Page): Promise<string> {
  await page.goto('/leave/new');
  await page.getByRole('button', { name: /^Sick/ }).click();
  await page.getByRole('button', { name: 'Next month' }).click();
  const openDays = page.getByRole('button', { name: /^\d{1,2} \w{3} \d{4}$/, disabled: false });
  await openDays.nth(0).click();
  await openDays.nth(SICK_DAYS - 1).click();
  await expect(page.getByText(`Working days: ${String(SICK_DAYS)}`)).toBeVisible();
  await page.getByRole('textbox', { name: 'Reason' }).fill('Surgery');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByRole('alert')).toContainText('needs a supporting document');
  await page.locator('input[type=file]').setInputFiles(PDF);
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('Request submitted')).toBeVisible();
  await expect(page).toHaveURL(/\/requests\/[\w-]+$/);
  return new URL(page.url()).pathname.split('/').at(-1) ?? '';
}

async function approve(page: Page): Promise<void> {
  await page.goto('/approvals');
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Request approved')).toBeVisible();
  await expect(page.getByText('All caught up')).toBeVisible();
}

async function seesNothingOf(page: Page, stranger: Account, requestId: string): Promise<void> {
  await signUp(page, 'Another company', stranger);
  await page.goto(`/approvals/${requestId}`);
  await expect(page.getByRole('alert').or(page.getByRole('status')).first()).toBeVisible();
  await expect(page.getByText('Surgery')).toHaveCount(0);
  await page.goto('/admin/employees');
  await expect(page.getByText('1 of 1')).toBeVisible();
}

test('a company from sign-up to its first approved leave', async ({ page, browser }) => {
  const admin = newAccount('admin');
  const employee = newAccount('mona');
  await signUp(page, 'Story company', admin);
  await placeOffice(page);
  await addEmployee(page, employee.email);

  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: OFFICE });
  await speakEnglish(context);
  const desk = await context.newPage();
  await acceptInvite(desk, employee);
  await signIn(desk, employee);
  await checkInAtOffice(desk);
  const requestId = await requestSickLeave(desk);
  await mailWith(admin.email, SUBJECTS.leaveSubmitted);

  await approve(page);
  await mailWith(employee.email, SUBJECTS.leaveApproved);

  await desk.goto('/requests');
  await expect(desk.getByRole('row').filter({ hasText: 'Sick leave' })).toContainText('Approved');
  await desk.goto('/home');
  await desk.getByRole('button', { name: /^Notifications: \d/ }).click();
  await expect(
    desk
      .getByRole('dialog')
      .getByText(/approved/i)
      .first(),
  ).toBeVisible();
  // An employee's menu and address bar both end at their own pages.
  await desk.goto('/admin/employees');
  await expect(desk.getByRole('heading', { name: "You don't have access" })).toBeVisible();
  await context.close();

  await signOut(page);
  await seesNothingOf(page, newAccount('stranger'), requestId);
});
