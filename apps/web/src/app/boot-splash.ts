// Takes the splash of index.html away once the first page is on screen: the session is checked, the page's code is
// there and its fonts are loaded (a slow font is not waited for). Call once, before the app renders.
import type { router } from './router';

const ELEMENT_ID = 'boot-splash';
/** Later pages: one that is not there after this long gets a splash of its own. */
const PENDING_AFTER_MS = 300;
const LONGEST_FONT_WAIT_MS = 800;
const LEAVE_MS = 180;

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

async function leave(): Promise<void> {
  const splash = document.getElementById(ELEMENT_ID);
  if (!splash) return;
  await Promise.race([document.fonts.ready, wait(LONGEST_FONT_WAIT_MS)]);
  splash.firstElementChild?.classList.add('splash-leaving');
  await wait(LEAVE_MS);
  splash.remove();
}

export function handOverSplash(appRouter: typeof router): void {
  const stop = appRouter.subscribe('onRendered', () => {
    stop();
    appRouter.update({ defaultPendingMs: PENDING_AFTER_MS });
    void leave();
  });
}
