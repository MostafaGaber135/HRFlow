// Visual order of mixed lines: what a reader should see from left to right on an Arabic or English page.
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

  it('leaves an English line as one run', () => {
    expect(textOf('15 Nov 2026 – 14 Dec 2026 (30 days)', 'ltr')).toHaveLength(1);
  });
});
