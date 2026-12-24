// Shared steps of the end-to-end stories: English pages that record blocked content, accounts with throwaway
// passwords, the office's surroundings and reading mail from Mailpit.
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const LINK = /https?:\/\/\S+/;
const CODE = /\b\d{6}\b/;
const MAIL_TIMEOUT_MS = 15_000;
export const SUBJECTS = {
  verification: /verification code/,
  reset: /password reset code/,
  welcome: /Welcome to HRFlow/,
  invite: /invited you/,
  passwordChanged: /password was changed/,
  emailCode: /Confirm your new/,
  stepUp: /Code to confirm a change/,
  emailChanged: /email address was changed/,
  leaveSubmitted: /New leave request/,
  leaveApproved: /leave request was approved/,
} as const;

export const OFFICE = { latitude: 30.0074, longitude: 31.4913, accuracy: 12 };
/** About 1.1 km to the north. */
export const FAR_AWAY = { ...OFFICE, latitude: OFFICE.latitude + 0.01 };

export interface Account {
  email: string;
  password: string;
}

export function newAccount(name: string): Account {
  const id = crypto.randomUUID();
  return { email: `${name}.${id}@e2e.test`, password: `Pass-${id}-9` };
}

declare global {
  interface Window {
    reportBlocked: (what: string) => void;
  }
}

/** Blank pages, which every tab starts as, have no storage. */
export async function speakEnglish(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    if (location.protocol.startsWith('http')) localStorage.setItem('hrflow.locale', 'en');
  });
}

/** Fails a test whose pages ran into the Content Security Policy or threw an error. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ context }, use) => {
      const problems: string[] = [];
      await context.exposeFunction('reportBlocked', (what: string) => problems.push(what));
      await speakEnglish(context);
      await context.addInitScript(() => {
        addEventListener('securitypolicyviolation', (event) => {
          window.reportBlocked(
            `${location.pathname}: ${event.effectiveDirective} ${event.blockedURI}`,
          );
        });
      });
      context.on('weberror', (error) => problems.push(error.error().message));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export async function signIn(page: Page, { email, password }: Account): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
}

export async function signUp(page: Page, company: string, admin: Account): Promise<void> {
  await page.goto('/signup');
  await page.getByRole('textbox', { name: 'Company name' }).fill(company);
  await page.getByRole('textbox', { name: 'Your full name' }).fill('Nora Adel');
  await page.getByRole('textbox', { name: 'Work email' }).fill(admin.email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(admin.password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create company account' }).click();
  await enterMailedCode(page, admin.email, SUBJECTS.verification);
  await expect(page).toHaveURL(/\/dashboard$/);
}

interface Mail {
  subject: string;
  text: string;
}

async function mailsTo(email: string): Promise<Mail[]> {
  const query = encodeURIComponent(`to:${email}`);
  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`);
  const { messages } = (await response.json()) as { messages: { ID: string }[] };
  return Promise.all(
    messages.map(async ({ ID }) => {
      const message = await fetch(`${MAILPIT_URL}/api/v1/message/${ID}`);
      const { Subject, Text } = (await message.json()) as { Subject: string; Text: string };
      return { subject: Subject, text: Text };
    }),
  );
}

/** The newest mail to this address with `subject`, waiting until it has arrived. */
export async function mailWith(email: string, subject: RegExp): Promise<Mail> {
  const find = async () => (await mailsTo(email)).find((mail) => subject.test(mail.subject));
  await expect.poll(async () => Boolean(await find()), { timeout: MAIL_TIMEOUT_MS }).toBe(true);
  const mail = await find();
  if (!mail) throw new Error('The mail disappeared.');
  return mail;
}

/** How many mails to this address have `subject`: taken before an action, so its own code can be told apart. */
export async function countMails(email: string, subject: RegExp): Promise<number> {
  return (await mailsTo(email)).filter((mail) => subject.test(mail.subject)).length;
}

/** Types the code of the first mail with `subject` that arrived after `before` of them (newest first). */
export async function enterNewCode(
  page: Page,
  email: string,
  subject: RegExp,
  before: number,
): Promise<void> {
  await expect
    .poll(() => countMails(email, subject), { timeout: MAIL_TIMEOUT_MS })
    .toBeGreaterThan(before);
  const newest = (await mailsTo(email)).find((mail) => subject.test(mail.subject));
  const code = CODE.exec(newest?.text ?? '')?.[0];
  if (!code) throw new Error('The mail has no code.');
  await page.getByLabel('Digit 1 of 6').click();
  await page.keyboard.type(code);
}

/** Step-up: the current password in the open drawer, then the code mailed to the account's address. */
export async function confirmWithCode(page: Page, email: string, password: string): Promise<void> {
  const before = await countMails(email, SUBJECTS.stepUp);
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name=currentPassword]').fill(password);
  await dialog.locator('button[type=submit]').click();
  await enterNewCode(page, email, SUBJECTS.stepUp, before);
}

/** Picks `option` in the searchable list named `field` (a department, a country). */
export async function pickSearched(page: Page, field: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: field, exact: true }).click();
  await page.getByRole('combobox', { name: /^Search/ }).fill(option);
  await page.getByRole('option', { name: option, exact: true }).click();
}

export async function enterMailedCode(page: Page, email: string, subject: RegExp): Promise<void> {
  const code = CODE.exec((await mailWith(email, subject)).text)?.[0];
  if (!code) throw new Error('The mail has no code.');
  await page.getByLabel('Digit 1 of 6').click();
  await page.keyboard.type(code);
}

/** The invite's link, the code asked for there, and the person's own password. */
export async function acceptInvite(page: Page, { email, password }: Account): Promise<void> {
  const link = LINK.exec((await mailWith(email, SUBJECTS.invite)).text)?.[0];
  if (!link) throw new Error('The mail has no link.');
  await page.goto(link);
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue(email);
  // Invited people are told it is a verification code: they have no password to reset yet.
  await replacePassword(page, { email, password }, SUBJECTS.verification);
}

/** From the filled address to the new password, on /forgot-password and /accept-invite. */
export async function replacePassword(
  page: Page,
  { email, password }: Account,
  codeSubject: RegExp = SUBJECTS.reset,
): Promise<void> {
  await page.getByRole('button', { name: 'Send the code' }).click();
  await enterMailedCode(page, email, codeSubject);
  await page.getByRole('textbox', { name: 'New password' }).fill(password);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}

export const ADMIN_PAGES = [
  '/dashboard',
  '/approvals',
  '/team',
  '/reports',
  '/admin/employees',
  '/admin/payroll',
  '/admin/roles',
  '/admin/settings',
  '/admin/audit',
  '/home',
  '/my-month',
  '/leave/new',
  '/requests',
  '/profile',
];

/** Opens every page an admin has, each with its own heading. */
export async function openEveryPage(page: Page): Promise<void> {
  for (const path of ADMIN_PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
}
