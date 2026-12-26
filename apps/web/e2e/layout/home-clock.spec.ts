// The clock on Home reads hours, minutes, seconds from left to right in both languages, also inside the Arabic page.
import { expect, test } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const WIDTHS = [390, 1440];
/** The pinned demo moment, 08:52:10 in the morning. */
const TIME = { ar: '08:52:10ص', en: '08:52:10AM' };

/** The letters of an element in the order they stand on the page, from its left edge to its right one. */
function lettersFromTheLeft(element: Element): string {
  const letters: { letter: string; left: number }[] = [];
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode as Text;
    for (let index = 0; index < text.data.length; index += 1) {
      const range = document.createRange();
      range.setStart(text, index);
      range.setEnd(text, index + 1);
      const letter = text.data.charAt(index);
      letters.push({ letter, left: range.getBoundingClientRect().left });
    }
  }
  letters.sort((one, other) => one.left - other.left);
  return letters.map(({ letter }) => letter).join('');
}

for (const locale of ['ar', 'en'] as const)
  test(`the clock on Home reads hours, minutes, seconds (${locale})`, async ({ page }) => {
    await mockApi(page, 'employee', { locale });
    await prepareApp(page, { locale, theme: 'light', reference: 'prototype' });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/home');
      const seconds = page.locator('small', { hasText: /^:\d\d$/ });
      await seconds.waitFor();
      const time = await seconds.locator('..').evaluate(lettersFromTheLeft);
      expect(time, `at ${String(width)}px`).toBe(TIME[locale]);
    }
  });
