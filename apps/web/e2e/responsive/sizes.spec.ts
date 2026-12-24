// Every page and everything that opens from it, in both languages, at every size of sizes.ts: see audit.ts for what
// is checked. A failure names the problem once, with all the sizes it was seen at.
import { expect, test, type Page } from '@playwright/test';
import type { Mode } from '../visual/screen-steps';
import { auditLayout } from './audit';
import { nameOf, QUICK_SIZES, SIZES, type Size } from './sizes';
import { openEverything, SURFACES } from './surfaces';

const QUICK = process.env.RESPONSIVE_SET === 'quick';
const PAGE_SIZES = QUICK ? QUICK_SIZES : SIZES;
/**
 * Chromium, with a finger and with a mouse, looks at what opens from a page at every size. The other two browsers,
 * several times slower on the largest screens, look at every page at every size and at what opens at one size of a kind.
 */
const openSizes = (browserName: string) => (browserName === 'chromium' ? SIZES : QUICK_SIZES);
/** From where things are opened: a phone, whose bars and cards differ, and a desktop. */
const OPEN_FROM: readonly Size[] = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
const MODES: readonly Mode[] = [
  { locale: 'ar', theme: 'light', reference: 'prototype' },
  { locale: 'en', theme: 'dark', reference: 'prototype' },
];

type Problems = Map<string, Set<string>>;

async function atEverySize(
  page: Page,
  sizes: readonly Size[],
  where: string,
  problems: Problems,
  touch: boolean,
  /** Opens the thing again where a new size closed it; false when it cannot be opened there. */
  stillOpen: () => Promise<boolean> = () => Promise.resolve(true),
) {
  const start = page.viewportSize() ?? OPEN_FROM[0];
  for (const size of sizes) {
    await page.setViewportSize(size);
    // Two frames for the page, and a moment for what is placed next to its button.
    await page.waitForTimeout(where === 'page' ? 40 : 120);
    if (!(await stillOpen())) continue;
    for (const problem of await auditLayout(page, { touch })) {
      const key = `${where}: ${problem}`;
      problems.set(key, (problems.get(key) ?? new Set()).add(nameOf(size)));
    }
  }
  if (start) await page.setViewportSize(start);
}

const listed = (problems: Problems) =>
  [...problems].map(([problem, sizes]) => `${problem} [${[...sizes].join(' ')}]`);

for (const { name, open, explore, shell } of SURFACES)
  for (const mode of MODES)
    test(`${name} (${mode.locale})`, async ({ page, hasTouch, browserName }) => {
      const problems: Problems = new Map();
      await open(page, mode);
      await atEverySize(page, PAGE_SIZES, 'page', problems, hasTouch);
      if (explore && !QUICK)
        for (const size of OPEN_FROM) {
          await page.setViewportSize(size);
          await openEverything(page, { shell: shell ?? false }, (what, stillOpen) =>
            atEverySize(
              page,
              // Like with like: what a phone shows is measured on phones, and the rest on wider screens.
              openSizes(browserName).filter(({ width }) =>
                size.width < 760 ? width < 760 : width >= 760,
              ),
              what,
              problems,
              hasTouch,
              stillOpen,
            ),
          );
        }
      expect(listed(problems)).toEqual([]);
    });
