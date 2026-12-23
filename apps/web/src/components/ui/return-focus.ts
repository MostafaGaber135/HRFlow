// Where the focus goes when a dialog or drawer closes: back to what opened it. Radix only knows openers that are its
// own <Trigger>; ours open from state, often from a menu that is gone by then, so the last place used is remembered.
import { useRef } from 'react';

const DIALOG = '[role="dialog"], [role="alertdialog"]';
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';

interface Opener {
  element: HTMLElement;
  /** What opened the dialog this opener was in, for when that dialog is gone too (step 1 of 2). */
  outer: Opener | null;
}

let lastUsed: HTMLElement | null = null;
const dialogOpeners = new WeakMap<Element, Opener>();

/** A menu item disappears with its menu: the button that opened the menu stands for it. */
function lasting(element: HTMLElement): HTMLElement {
  const trigger = element.closest('[role="menu"]')?.getAttribute('aria-labelledby');
  return (trigger ? document.getElementById(trigger) : null) ?? element;
}

function remember(event: Event) {
  if (!(event.target instanceof Element)) return;
  // Safari does not focus a clicked button, so clicks count too.
  const element = event.target.closest<HTMLElement>(FOCUSABLE);
  if (element) lastUsed = lasting(element);
}

if (typeof document !== 'undefined') {
  document.addEventListener('focusin', remember, true);
  document.addEventListener('pointerdown', remember, true);
}

function openerNow(): Opener | null {
  if (!lastUsed) return null;
  const dialog = lastUsed.closest(DIALOG);
  return { element: lastUsed, outer: (dialog && dialogOpeners.get(dialog)) ?? null };
}

function giveBack(opener: Opener | null) {
  let place = opener;
  while (place && !place.element.isConnected) place = place.outer;
  const target = place?.element ?? document.getElementById('main');
  // Another dialog took over (the next step): the focus is its business now.
  const open = [...document.querySelectorAll(`:is(${DIALOG})[data-state="open"]`)];
  if (open.length > 0 && !open.some((dialog) => target && dialog.contains(target))) return;
  target?.focus();
}

/** Spread on a Radix Dialog.Content or AlertDialog.Content. */
export function useReturnFocus() {
  const opener = useRef<Opener | null>(null);
  return {
    onOpenAutoFocus: (event: Event) => {
      opener.current = openerNow();
      if (event.currentTarget instanceof Element && opener.current)
        dialogOpeners.set(event.currentTarget, opener.current);
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      giveBack(opener.current);
    },
  };
}
