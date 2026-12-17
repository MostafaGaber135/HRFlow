// Element-level visual regression: tight crops of small controls (checkbox, switch, badge, select, language
// switch, sign-in tabs) against the same element in the design, in ar/en and light/dark, at 2x and a strict
// pixel threshold, so defects too small to move a full-screen diff (an off-centre check mark) still fail.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { budgetFor } from './budgets';
import { comparePngs } from './compare';
import { recordResult, saveImages } from './report';
import { mockApi } from './screen-fixtures';

/** Stricter than the 0.1 used for whole screens: small controls must match almost exactly. */
const ELEMENT_PIXEL_THRESHOLD = 0.05;
/** Room around the element for the focus ring (2px offset + 2px outline) and the border's anti-aliasing. */
const CROP_PADDING = 6;
const PROTOTYPE_TABS_WIDTH = 382;

type Locale = 'ar' | 'en';
type Theme = 'light' | 'dark';
type State = 'default' | 'unchecked' | 'hover' | 'focus' | 'disabled';

interface Side {
  open: (page: Page, locale: Locale, theme: Theme) => Promise<void>;
  find: (page: Page, locale: Locale) => Locator;
  /** Drawn at this width: for parts that fill a container we changed on purpose. */
  width?: number;
}

interface ElementCase {
  name: string;
  reference: Side;
  app: Side;
  states: readonly State[];
}

const PANE_DIRECTION: Record<Locale, string> = { ar: 'rtl', en: 'ltr' };

function designPreview(
  directory: string,
  select: (pane: Locator, locale: Locale) => Locator,
): Side {
  return {
    open: async (page, _locale, theme) => {
      await page.goto(`/__design/components/${directory}/preview.html?theme=${theme}`, {
        waitUntil: 'networkidle',
      });
    },
    find: (page, locale) => select(page.locator(`.pane[dir=${PANE_DIRECTION[locale]}]`), locale),
  };
}

function replica(slug: string, select: (pane: Locator, locale: Locale) => Locator): Side {
  return {
    open: async (page, _locale, theme) => {
      await page.goto(`/design-system/${slug}?theme=${theme}`, { waitUntil: 'networkidle' });
    },
    find: (page, locale) =>
      select(page.locator(`[data-locale-root][dir=${PANE_DIRECTION[locale]}]`), locale),
  };
}

function prototypeSignIn(select: (page: Page) => Locator): Side {
  return {
    open: async (page, locale, theme) => {
      await page.goto('/__design/screens/html/01-LoginScreen.html', { waitUntil: 'networkidle' });
      if (locale === 'en') await page.locator('[data-act=lang][data-v=en]').first().click();
      if (theme === 'dark') await page.locator('[data-act=theme]').first().click();
    },
    find: (page) => select(page),
  };
}

function appSignIn(select: (page: Page) => Locator): Side {
  return {
    open: async (page, locale, theme) => {
      await page.addInitScript(
        (preferences) => {
          localStorage.setItem('hrflow.locale', preferences.locale);
          localStorage.setItem('hrflow.theme', preferences.theme);
        },
        { locale, theme },
      );
      await mockApi(page);
      await page.goto('/login', { waitUntil: 'networkidle' });
    },
    find: (page) => select(page),
  };
}

const PENDING_BADGE: Record<Locale, string> = { ar: 'قيد المراجعة', en: 'Pending' };
const PRESENT_BADGE: Record<Locale, string> = { ar: 'حاضر', en: 'Present' };

const ELEMENTS: readonly ElementCase[] = [
  {
    name: 'checkbox',
    reference: designPreview('Inputs', (pane) => pane.locator('.cb')),
    app: replica('inputs', (pane) => pane.getByRole('checkbox')),
    states: ['default', 'unchecked', 'hover', 'focus', 'disabled'],
  },
  {
    name: 'switch',
    reference: designPreview('Inputs', (pane) => pane.locator('.switch')),
    app: replica('inputs', (pane) => pane.getByRole('switch')),
    states: ['default', 'unchecked'],
  },
  {
    name: 'badge-status',
    reference: designPreview('Badges', (pane, locale) =>
      pane.locator('.badge', { hasText: PENDING_BADGE[locale] }),
    ),
    app: replica('badges', (pane, locale) =>
      pane.getByText(PENDING_BADGE[locale], { exact: true }).first(),
    ),
    states: ['default'],
  },
  {
    name: 'badge-icon',
    reference: designPreview('Badges', (pane, locale) =>
      pane.locator('.badge', { hasText: PRESENT_BADGE[locale] }),
    ),
    app: replica('badges', (pane, locale) =>
      pane.getByText(PRESENT_BADGE[locale], { exact: true }).first(),
    ),
    states: ['default'],
  },
  {
    name: 'select',
    reference: designPreview('Inputs', (pane) => pane.locator('select.select')),
    app: replica('inputs', (pane) => pane.getByRole('combobox')),
    states: ['default'],
  },
  {
    name: 'language-switch',
    reference: prototypeSignIn((page) => page.locator('.auth-top .seg')),
    app: appSignIn((page) => page.getByRole('radiogroup')),
    states: ['default'],
  },
  {
    name: 'sign-in-tabs',
    reference: prototypeSignIn((page) => page.locator('.seg.full')),
    // The sign-in card has more padding than the prototype's (Phase 9, A6); the tabs themselves are the same.
    app: { ...appSignIn((page) => page.locator('main nav')), width: PROTOTYPE_TABS_WIDTH },
    states: ['default'],
  },
];

async function applyState(page: Page, element: Locator, state: State): Promise<void> {
  if (state === 'unchecked') await element.click();
  if (state === 'hover') await element.hover();
  if (state === 'focus') {
    await page.keyboard.press('Shift');
    await element.focus();
  }
  if (state === 'disabled') {
    await element.evaluate((node) => {
      node.setAttribute('disabled', '');
    });
  }
  if (state !== 'hover') await page.mouse.move(0, 0);
}

async function cropOf(
  page: Page,
  side: Side,
  locale: Locale,
  theme: Theme,
  state: State,
): Promise<Buffer> {
  await side.open(page, locale, theme);
  await page.evaluate(() => document.fonts.ready);
  const element = side.find(page, locale);
  if (side.width)
    await element.evaluate((node, width) => {
      node.style.width = `${String(width)}px`;
    }, side.width);
  await applyState(page, element, state);
  const box = await element.boundingBox();
  if (!box) throw new Error('Element is not visible');
  return page.screenshot({
    animations: 'disabled',
    caret: 'hide',
    clip: {
      x: box.x - CROP_PADDING,
      y: box.y - CROP_PADDING,
      width: box.width + CROP_PADDING * 2,
      height: box.height + CROP_PADDING * 2,
    },
  });
}

for (const element of ELEMENTS) {
  for (const state of element.states) {
    for (const locale of ['ar', 'en'] as const) {
      for (const theme of ['light', 'dark'] as const) {
        const key = `element.${element.name}${state === 'default' ? '' : `-${state}`}.${locale}-${theme}`;
        test(key, async ({ page }) => {
          const expected = await cropOf(page, element.reference, locale, theme, state);
          const actual = await cropOf(page, element.app, locale, theme, state);
          const comparison = comparePngs(expected, actual, ELEMENT_PIXEL_THRESHOLD);
          const budget = budgetFor(key);
          saveImages(key, { expected, actual, diff: comparison.diffPng });
          recordResult({
            key,
            reference: `${element.name} (${state})`,
            diffPercent: comparison.diffPercent,
            budgetPercent: budget.maxPercent,
            sizeMatches: comparison.sizeMatches,
            size: `${String(comparison.width)}x${String(comparison.height)}`,
            note: `Element crop, pixel threshold ${String(ELEMENT_PIXEL_THRESHOLD)}. ${budget.reason}`,
          });
          expect(comparison.sizeMatches, `${key}: element size differs`).toBe(true);
          expect(
            comparison.diffPercent,
            `${key}: ${comparison.diffPercent.toFixed(2)}%`,
          ).toBeLessThanOrEqual(budget.maxPercent);
        });
      }
    }
  }
}
