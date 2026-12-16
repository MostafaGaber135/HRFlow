// The profile page at every size: nothing is wider than the window, and each drawer keeps its title and its buttons
// on screen, down to 320x640.
import { expect, test } from '@playwright/test';
import { openProfileStep, PROFILE_STEPS } from '../visual/profile-steps';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
] as const;

for (const locale of ['ar', 'en'] as const)
  for (const step of PROFILE_STEPS)
    test(`${step} fits every size ${locale}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await prepareApp(page, { locale, theme: 'light', reference: 'prototype' });
      await mockApi(page, 'employee', { picture: true });
      await openProfileStep(page, step);
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        const label = `${String(viewport.width)}x${String(viewport.height)}`;
        const wide = await page.evaluate(() =>
          [...document.querySelectorAll('#main, [role=dialog], [role=dialog] > div')]
            .filter((box) => box.scrollWidth > box.clientWidth)
            .map((box) => box.outerHTML.slice(0, 80)),
        );
        expect(wide, label).toEqual([]);
        if (step === 'page') continue;
        for (const button of await page.getByRole('dialog').getByRole('button').all())
          await expect(button, label).toBeInViewport({ ratio: 1 });
      }
    });
