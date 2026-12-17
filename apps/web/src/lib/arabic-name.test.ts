import { describe, expect, it } from 'vitest';
import { hasArabicLetters, needsArabicHint } from './arabic-name';

describe('needsArabicHint', () => {
  it('stays quiet for empty fields and names with Arabic letters', () => {
    for (const name of ['', '   ', 'أحمد محمد', 'هدى Fathy', 'مُنى'])
      expect(needsArabicHint(name)).toBe(false);
  });

  it('hints for Latin letters, digits and Arabic-Indic digits alone', () => {
    for (const name of ['Ahmed Mohamed', '1234', '١٢٣', '—'])
      expect(needsArabicHint(name)).toBe(true);
  });

  it('does not count Arabic punctuation or digits as letters', () => {
    expect(hasArabicLetters('،؟٣')).toBe(false);
  });
});
