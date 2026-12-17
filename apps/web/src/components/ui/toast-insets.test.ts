// Toast placement: the corner of the content area, clear of the sidebar and the phone bottom bar.
// insetsFor turns #main's box into Sonner offsets; phoneOffset lifts phone toasts above the bottom bar.
import { describe, expect, it } from 'vitest';
import { insetsFor, phoneOffset, TOAST_GAP_PIXELS } from './toast-insets';

const viewport = { width: 1440, height: 900 };

describe('toast insets', () => {
  it('keeps the plain gap on pages without the app shell', () => {
    expect(insetsFor(null, viewport)).toEqual({ left: 20, right: 20, bottom: 20 });
  });

  it('moves past a 248px sidebar on the inline start (left in English, right in Arabic)', () => {
    const englishMain = new DOMRect(248, 64, 1192, 836);
    expect(insetsFor(englishMain, viewport).left).toBe(248 + TOAST_GAP_PIXELS);
    const arabicMain = new DOMRect(0, 64, 1192, 836);
    expect(insetsFor(arabicMain, viewport).right).toBe(248 + TOAST_GAP_PIXELS);
  });

  it('rises above a 64px bottom bar on phones and spans the width', () => {
    const insets = insetsFor(new DOMRect(0, 56, 375, 692), { width: 375, height: 812 });
    expect(insets.bottom).toBe(64 + TOAST_GAP_PIXELS);
    expect(phoneOffset(insets)).toEqual({ bottom: 76, left: 12, right: 12 });
  });
});
