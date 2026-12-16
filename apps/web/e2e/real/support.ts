// Shared steps of the end-to-end stories: English pages that record blocked content, accounts with throwaway
// passwords, the office's surroundings and reading mail from Mailpit.
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const LINK = /https?:\/\/\S+/;

export const OFFICE = { latitude: 30.0074, longitude: 31.4913, accuracy: 12 };
/** About 1.1 km to the north. */
export const FAR_AWAY = { ...OFFICE, latitude: OFFICE.latitude + 0.01 };

export interface Account {
  email: string;
  password: string;
}

export function newAccount(name: string): Account {
  const id = crypto.randomUUID();
  return { email: `${name}.${id}@e2e.test`, password: `pass-${id}` };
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
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** The link in the newest of `count` mails to this address. */
export async function mailedLink(email: string, count = 1): Promise<string> {
  const query = encodeURIComponent(`to:${email}`);
  const search = async () => {
    const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`);
    return ((await response.json()) as { messages: { ID: string }[] }).messages;
  };
  await expect.poll(async () => (await search()).length).toBe(count);
  const id = (await search())[0]?.ID ?? '';
  const message = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`);
  const link = LINK.exec(((await message.json()) as { Text: string }).Text)?.[0];
  if (!link) throw new Error('The mail has no link.');
  return link;
}

export async function setPassword(page: Page, link: string, password: string): Promise<void> {
  // Leaving first: the same address with another "#..." part would not load the page again.
  await page.goto('about:blank');
  await page.goto(link);
  await page.getByRole('textbox', { name: 'New password' }).fill(password);
  await page.getByRole('button', { name: 'Save password' }).click();
}
