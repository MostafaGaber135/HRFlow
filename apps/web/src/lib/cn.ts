// Joins class names and resolves Tailwind conflicts, aware of the HRFlow type scale and component metrics.
// Use cn('h-10 px-4', isSmall && 'h-8 px-3', className) in every component.
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const TOKEN_TEXT_SIZES = [
  'display-lg',
  'display-md',
  'title-lg',
  'title-md',
  'card-title',
  'title-sm',
  'body',
  'body-sm',
  'label',
  'caption',
  'brand',
  'rail-count',
  'ui',
  'ui-sm',
  'hero-title',
  'hero-body',
  'title-phone',
  'micro',
];

/** Named sizes from globals.css (--spacing-*) so w-sidebar and w-55 are seen as the same property. */
const TOKEN_SPACING = [
  'sidebar',
  'sidebar-rail',
  'drawer',
  'modal',
  'toast-min',
  'toast-max',
  'menu',
];

const mergeTokenClasses = extendTailwindMerge({
  extend: {
    theme: { spacing: TOKEN_SPACING },
    classGroups: {
      'font-size': [{ text: TOKEN_TEXT_SIZES }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return mergeTokenClasses(clsx(inputs));
}
