// Visual order of mixed lines: what a reader should see from left to right on an Arabic or English page.
import { formatMoney } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { visualRuns } from './pdf-text.js';

const textOf = (line: string, direction: 'ltr' | 'rtl') =>
  visualRuns(line, direction).map((run) => run.text);

describe('visualRuns', () => {
  it('puts the day on the right and the year on the left of an Arabic date', () => {
    expect(textOf('14 ديسمبر 2026', 'rtl')).toEqual(['2026', ' ديسمبر ', '14']);
  });

  it('mirrors brackets around Latin letters and draws them with the Latin font', () => {
    expect(visualRuns('تقنية (IT)', 'rtl')).toEqual([
      { text: '(', script: 'latin' },
      { text: 'IT', script: 'latin' },
      { text: ')', script: 'latin' },
      { text: 'تقنية ', script: 'arabic' },
    ]);
  });

  it('draws Arabic-Indic digits with the Arabic font', () => {
    expect(visualRuns('فرع ٢', 'rtl')).toEqual([
      { text: '٢', script: 'arabic' },
      { text: 'فرع ', script: 'arabic' },
    ]);
  });

  it('drops invisible marks and joins a letter with its separate hamza', () => {
    expect(visualRuns('\u200Fا\u0654حمد\u200E', 'rtl')).toEqual([
      { text: 'أحمد', script: 'arabic' },
    ]);
  });

  it('keeps the minus of an amount at the left of its number, with the currency further left in Arabic', () => {
    expect(textOf(formatMoney(-140_000, 'ar'), 'rtl')).toEqual(['م', '.', ' ج', '-1,400.00']);
    expect(textOf(formatMoney(-140_000, 'en'), 'ltr')).toEqual(['-1,400.00 EGP']);
  });

  it('leaves an English line as one run', () => {
    expect(textOf('15 Nov 2026 – 14 Dec 2026 (30 days)', 'ltr')).toHaveLength(1);
  });
});
