// The demo's language switch: it changes every page in place, for the same person, also after the hourly reset.
import { expect, test, type Page } from '@playwright/test';
import { chooseLanguage, enter, personOf, ROLE_BUTTON, visitEveryPage } from './visitor';
import { strangeWords, type Language } from './words';

const RESET_URL = 'http://localhost:3111/';
const RESET_AT_PAGE = 3;

/** Texts change with the next answer of the server, a moment after the switch. */
async function expectOnly(page: Page, language: Language, where: string): Promise<void> {
  await expect
    .poll(() => strangeWords(page, language), {
      message: `${where} in ${language}`,
      timeout: 5_000,
    })
    .toEqual([]);
}

for (const role of ['owner', 'manager', 'employee'] as const)
  test(`${role}: the switch changes every page in place, also after the hourly reset`, async ({
    page,
    request,
  }) => {
    await enter(page, role, 'en');
    const person = await personOf(page);
    let visited = 0;
    await visitEveryPage(page, async (path) => {
      visited += 1;
      // The reset happens while the visitor is inside, once the first pages have been read.
      if (visited === RESET_AT_PAGE) expect((await request.post(RESET_URL)).status()).toBe(204);
      const address = page.url();
      for (const language of ['ar', 'en'] as const) {
        await chooseLanguage(page, language);
        await expectOnly(page, language, path);
        expect(page.url()).toBe(address);
      }
    });
    expect(visited).toBeGreaterThan(RESET_AT_PAGE);
    expect(await personOf(page)).toBe(person);
  });

test('the sign-in page follows the switch too, and shows no password', async ({ page }) => {
  await page.goto('/login');
  for (const language of ['ar', 'en'] as const) {
    await chooseLanguage(page, language);
    await expectOnly(page, language, '/login');
    for (const names of Object.values(ROLE_BUTTON))
      await expect(page.getByRole('button', { name: names[language], exact: true })).toBeVisible();
    await expect(page.locator('input[type=password]')).toHaveValue('');
  }
});
