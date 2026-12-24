// What can go wrong with a page's layout, measured in the page itself: sideways scrolling, texts and controls outside
// the screen, on top of each other or cut off, controls that cannot be reached, and touch targets that are too small.
import type { Page } from '@playwright/test';

export interface AuditOptions {
  /** Fingers, not a mouse: targets must be at least 44 px. */
  touch?: boolean;
  /** The widest the content may be. */
  maxContentWidth?: number;
}

function measure({
  touch,
  maxContentWidth,
  width,
}: {
  touch: boolean;
  maxContentWidth: number;
  width: number;
}): string[] {
  const SLACK = 1.5;
  const TARGET = 44;
  const found = new Set<string>();
  const layers = [
    ...document.querySelectorAll(
      '[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-radix-popper-content-wrapper]',
    ),
  ].filter((element) => element.checkVisibility());
  const layer = layers.at(-1)?.closest('[data-radix-popper-content-wrapper]') ?? layers.at(-1);
  const scope = layer ?? document.body;
  const name = (element: Element) => {
    const words = element.getAttribute('aria-label') ?? element.textContent.trim();
    return `<${element.tagName.toLowerCase()}> "${words.replace(/\s+/g, ' ').replace(/\d+/g, '#').slice(0, 40)}"`;
  };
  const styleOf = (element: Element) => getComputedStyle(element);
  /** Text for screen readers only, or a part drawn by the map library. */
  const ignored = (element: Element) =>
    element.closest(
      '.sr-only, .leaflet-container, [aria-hidden=true], [data-sonner-toaster], script, style',
    ) !== null || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const scrollerOf = (element: Element): Element | null => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const { overflowX, overflowY } = styleOf(parent);
      if (/auto|scroll/.test(overflowX + overflowY)) return parent;
    }
    return null;
  };

  // 1. Nothing scrolls sideways.
  const root = document.scrollingElement ?? document.documentElement;
  // A phone zooms out to show a page that is too wide, so its own idea of the width is no measure.
  if (root.scrollWidth > width + SLACK)
    found.add(`the page scrolls sideways (${String(root.scrollWidth)})`);
  for (const element of scope.querySelectorAll('*')) {
    if (!/auto|scroll/.test(styleOf(element).overflowX) || ignored(element)) continue;
    // A row of tabs may be longer than a small phone: people swipe it.
    if (element.matches('[role=tablist]')) continue;
    // The browser's own text size: 1.5 for "Very large".
    const textScale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    // A column for each role cannot fit the smallest phones; the permission's name stays in sight beside them.
    if (element.matches('[data-matrix]') && innerWidth < 344 * textScale) continue;
    if (element.scrollWidth > element.clientWidth + SLACK && element.clientWidth > 0)
      found.add(`scrolls sideways: ${element.id ? `#${element.id}` : name(element)}`);
  }

  // 2. Texts and controls stay on the screen, uncut, and apart from each other.
  const pieces: { element: Element; box: DOMRect }[] = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element || !node.textContent?.trim() || ignored(element)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const box of range.getClientRects()) if (box.width > 1) pieces.push({ element, box });
  }
  const shown: { element: Element; box: DOMRect; height: number }[] = [];
  for (const { element, box } of pieces) {
    let [left, right, top, bottom] = [box.left, box.right, box.top, box.bottom];
    let ends = false;
    for (
      let parent: Element | null = element;
      parent && parent !== document.body;
      parent = parent.parentElement
    ) {
      const style = styleOf(parent);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') {
        if (style.position === 'fixed') break;
        continue;
      }
      const clip = parent.getBoundingClientRect();
      ends ||= style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none';
      const scrolls = /auto|scroll/.test(style.overflowX + style.overflowY);
      const cut = Math.max(clip.left - left, right - clip.right);
      if (cut > SLACK + 1 && !ends && !scrolls && clip.width > 1)
        found.add(`cut off: ${name(element)}`);
      left = Math.max(left, clip.left);
      right = Math.min(right, clip.right);
      top = Math.max(top, clip.top);
      bottom = Math.min(bottom, clip.bottom);
      if (style.position === 'fixed') break;
    }
    if (right - left < 2 || bottom - top < 2) continue;
    if (left < -SLACK || right > innerWidth + SLACK)
      found.add(`outside the screen: ${name(element)}`);
    shown.push({
      element,
      box: new DOMRect(left, top, right - left, bottom - top),
      height: box.height,
    });
  }
  // Only what is painted on top counts: a text under a fixed bar is not shown.
  const visible = shown.filter(({ element, box }) => {
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return top !== null && (top.contains(element) || element.contains(top));
  });
  for (const [index, a] of visible.entries())
    for (const b of visible.slice(index + 1)) {
      if (a.element === b.element || a.element.contains(b.element) || b.element.contains(a.element))
        continue;
      const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const high = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (wide > 3 && high > Math.min(a.height, b.height) * 0.4)
        found.add(`overlap: ${name(a.element)} and ${name(b.element)}`);
    }

  // 3. A text never sticks out of the button, badge or card it is in.
  for (const box of scope.querySelectorAll('button, a, [role=tab], [role=radio], td, th')) {
    if (ignored(box)) continue;
    const outer = box.getBoundingClientRect();
    if (outer.width === 0 || styleOf(box).display === 'inline') continue;
    if (
      box.scrollWidth > box.clientWidth + 2 &&
      styleOf(box).overflowX === 'visible' &&
      box.clientWidth > 0
    ) {
      const inside = shown.filter(({ element }) => box.contains(element));
      if (
        inside.some(({ box: text }) => text.right > outer.right + 2 || text.left < outer.left - 2)
      )
        found.add(`sticks out: ${name(box)}`);
    }
  }

  // 4. Every control can be scrolled to and pressed.
  const CONTROLS =
    'button, a[href], input:not([type=hidden]), select, textarea, [role=tab], [role=menuitem], [role=option], [role=combobox], [role=switch], [role=checkbox], [role=radio], [role=slider]';
  const places = [...document.querySelectorAll('*')]
    .filter((element) => element.scrollTop > 0 || element.scrollHeight > element.clientHeight + 1)
    .map((element) => ({ element, top: element.scrollTop }));
  for (const control of scope.querySelectorAll<HTMLElement>(CONTROLS)) {
    if (ignored(control) || styleOf(control).pointerEvents === 'none') continue;
    const hidden = control.getBoundingClientRect();
    if (hidden.width < 3 || hidden.height < 3) continue;
    if (styleOf(control).opacity === '0') continue;
    control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const box = control.getClientRects()[0] ?? control.getBoundingClientRect();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const top = document.elementFromPoint(x, y);
    const own = (element: Element | null) =>
      element !== null &&
      (control.contains(element) ||
        (element.contains(control) && !(scrollerOf(control)?.contains(element) === false)) ||
        (element.closest('label')?.contains(control) ?? false));
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight)
      found.add(`out of reach: ${name(control)}`);
    // A toast goes away by itself and can be dismissed.
    else if (!own(top) && !top?.closest('[data-sonner-toaster]'))
      found.add(`covered: ${name(control)} by ${top ? name(top) : 'nothing'}`);
    if (!touch || control.matches(':disabled')) continue;
    // Links inside a sentence keep the size of their text (WCAG 2.5.8 names them as the exception).
    if (styleOf(control).display === 'inline') continue;
    const label = control.closest('label');
    const area = (label ?? control).getBoundingClientRect();
    const more = getComputedStyle(control, '::after');
    const after =
      more.position === 'absolute' && more.content !== 'none' && more.pointerEvents !== 'none';
    const wide = Math.max(area.width, after ? parseFloat(more.width) || 0 : 0);
    const high = Math.max(area.height, after ? parseFloat(more.height) || 0 : 0);
    // Seven days have to share the width of the smallest phones.
    const day = /^\d+ \S+ \d{4}/.test(control.getAttribute('aria-label') ?? '');
    // The six boxes of a code: a phone fills them all from the message, and typing moves on by itself.
    if (control.closest('[data-slot=otp-input]')) continue;
    const widest = day ? Math.min(TARGET, (innerWidth - 34) / 7) : TARGET;
    if (wide < widest - 0.5 || high < TARGET - 0.5) found.add(`small target: ${name(control)}`);
  }
  for (const { element, top } of places) element.scrollTop = top;

  // 5. A dialog fits on the screen.
  if (layer) {
    const box = layer.getBoundingClientRect();
    if (
      box.left < -SLACK ||
      box.right > innerWidth + SLACK ||
      box.top < -SLACK ||
      box.bottom > innerHeight + SLACK
    )
      found.add(`does not fit: ${name(layer)}`);
  }

  // 6. Lines stay a comfortable length on very wide screens.
  const content = document.querySelector('#main > div')?.getBoundingClientRect();
  if (content && content.width > maxContentWidth)
    found.add(`content is ${String(content.width)}px wide`);
  return [...found];
}

const SETTLE_MS = 300;
const SETTLE_TRIES = 6;

export async function auditLayout(page: Page, options: AuditOptions = {}): Promise<string[]> {
  const settings = {
    touch: options.touch ?? false,
    maxContentWidth: options.maxContentWidth ?? 1300,
    width: page.viewportSize()?.width ?? 0,
  };
  let problems = await page.evaluate(measure, settings);
  // Charts, lists and what hangs from a button follow a new size a moment later: only what stays is a problem.
  for (let tries = 0; problems.length > 0 && tries < SETTLE_TRIES; tries += 1) {
    await page.waitForTimeout(SETTLE_MS);
    problems = await page.evaluate(measure, settings);
  }
  return problems;
}
