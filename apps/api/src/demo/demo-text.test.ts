// The demo's sample texts follow the language on screen; anything else passes through untouched.
import { describe, expect, it } from 'vitest';
import { DEMO_TEXT, inLanguage } from './demo-text.js';

describe('9d-C6 the demo speaks the language on screen', () => {
  it('turns known sample texts into either language, however deep they are', () => {
    const answer = { items: [{ reason: 'التهاب في الحلق', comments: [{ body: DEMO_TEXT.ar }] }] };
    const english = { items: [{ reason: 'Throat infection', comments: [{ body: DEMO_TEXT.en }] }] };
    expect(inLanguage(answer, 'en')).toEqual(english);
    expect(inLanguage(english, 'ar')).toEqual(answer);
  });

  it('leaves other values alone', () => {
    const at = new Date();
    expect(inLanguage({ at, count: 3, none: null, text: 'R-1052' }, 'en')).toEqual({
      ...{ at, count: 3, none: null, text: 'R-1052' },
    });
  });
});
