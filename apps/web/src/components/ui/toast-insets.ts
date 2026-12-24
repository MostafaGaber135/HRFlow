// Where toasts sit: the bottom corner of the content area (#main), so they never cover the sidebar's
// user block, the phone bottom navigation or the drawer footers that open from the inline end.
import { useEffect, useState } from 'react';

export const TOAST_GAP_PIXELS = 20;
const PHONE_GAP_PIXELS = 12;

export interface ToastInsets {
  left: number;
  right: number;
  bottom: number;
}

const VIEWPORT_ONLY: ToastInsets = {
  left: TOAST_GAP_PIXELS,
  right: TOAST_GAP_PIXELS,
  bottom: TOAST_GAP_PIXELS,
};

/** Gaps from the viewport edges to the content area's corner, plus the normal toast gap. */
export function insetsFor(main: DOMRect | null, viewport: { width: number; height: number }) {
  if (!main) return VIEWPORT_ONLY;
  return {
    left: Math.max(0, Math.round(main.left)) + TOAST_GAP_PIXELS,
    right: Math.max(0, Math.round(viewport.width - main.right)) + TOAST_GAP_PIXELS,
    bottom: Math.max(0, Math.round(viewport.height - main.bottom)) + TOAST_GAP_PIXELS,
  };
}

function measure(): ToastInsets {
  const main = document.getElementById('main');
  return insetsFor(main?.getBoundingClientRect() ?? null, {
    width: window.innerWidth,
    height: window.innerHeight,
  });
}

function sameInsets(a: ToastInsets, b: ToastInsets) {
  return a.left === b.left && a.right === b.right && a.bottom === b.bottom;
}

/** Watches whichever #main is on the page; calls back when it appears, goes or changes size. */
function watchMain(onChange: () => void) {
  const resize = new ResizeObserver(onChange);
  let watched: HTMLElement | null | undefined;
  const follow = () => {
    const main = document.getElementById('main');
    if (main === watched) return;
    resize.disconnect();
    watched = main;
    if (main) resize.observe(main);
    onChange();
  };
  const pages = new MutationObserver(follow);
  pages.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', onChange);
  follow();
  return () => {
    pages.disconnect();
    resize.disconnect();
    window.removeEventListener('resize', onChange);
  };
}

/** Follows #main as the sidebar collapses, the bottom bar appears or a page without a shell opens. */
export function useToastInsets(dir: 'ltr' | 'rtl'): ToastInsets {
  const [insets, setInsets] = useState<ToastInsets>(VIEWPORT_ONLY);
  useEffect(() => {
    const update = () => {
      setInsets((previous) => {
        const next = measure();
        return sameInsets(previous, next) ? previous : next;
      });
    };
    return watchMain(update);
    // Changing the language moves #main to the other side without resizing it (BUG-J4).
  }, [dir]);
  return insets;
}

/** On phones toasts span the content width above the bottom navigation. */
export function phoneOffset(insets: ToastInsets) {
  return {
    bottom: insets.bottom - TOAST_GAP_PIXELS + PHONE_GAP_PIXELS,
    left: insets.left - TOAST_GAP_PIXELS + PHONE_GAP_PIXELS,
    right: insets.right - TOAST_GAP_PIXELS + PHONE_GAP_PIXELS,
  };
}
