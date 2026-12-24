// What a page says, for telling one language from the other: the text on screen, the names screen readers hear,
// placeholders, field values and the tab's title.
import type { Page } from '@playwright/test';

export type Language = 'ar' | 'en';

const ARABIC = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufefc]/;
const LATIN = /[A-Za-z]/;
/**
 * Stays Latin in Arabic: e-mail addresses, employee numbers and request codes, the product's and the map's names, file
 * formats, the letters a password needs, the CSV file's date form and the key that opens the notifications. The language switch names each language in its own letters.
 */
const LATIN_IN_ARABIC =
  /[\w.+-]+@[\w.-]+|\bEMP-\d+|\bR-\d+|\b(HRFlow|OpenStreetMap)\b|\b(PDF|Excel|CSV|JPG|JPEG|PNG|WebP|MB)\b|\.pdf\b|a–z|A–Z|YYYY-MM-DD|alt\+T$/g;
const SWITCH = new Set(['العربية', 'English']);

function collectWords(): string[] {
  const words: string[] = [document.title];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)) continue;
    // Screen reader text counts; what is not rendered at all does not.
    if (parent.checkVisibility()) words.push(node.textContent ?? '');
  }
  for (const element of document.querySelectorAll('body *')) {
    if (!element.checkVisibility()) continue;
    for (const name of ['aria-label', 'title', 'placeholder', 'alt', 'aria-valuetext'])
      words.push(element.getAttribute(name) ?? '');
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
      words.push(['checkbox', 'radio'].includes(element.type) ? '' : element.value);
  }
  return [...new Set(words.map((word) => word.trim()).filter(Boolean))];
}

/** Everything on the page that is not in `language`. */
export async function strangeWords(page: Page, language: Language): Promise<string[]> {
  const words = await page.evaluate(collectWords);
  return words.filter((word) => {
    if (SWITCH.has(word)) return false;
    return language === 'en' ? ARABIC.test(word) : LATIN.test(word.replace(LATIN_IN_ARABIC, ''));
  });
}
