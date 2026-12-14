// Catalogue of design-system replicas and the docs/design preview each one is compared with.
// Shared by the router (page per slug) and the Playwright visual-regression suite.
export const PREVIEW_CATALOG = [
  { slug: 'buttons', referenceDirectory: 'Buttons', title: 'Buttons' },
  { slug: 'inputs', referenceDirectory: 'Inputs', title: 'Inputs' },
  { slug: 'badges', referenceDirectory: 'Badges', title: 'Badges' },
  { slug: 'data-table', referenceDirectory: 'DataTable', title: 'Data table' },
  { slug: 'modal', referenceDirectory: 'Modal', title: 'Modal' },
  { slug: 'toast', referenceDirectory: 'Toast', title: 'Toast' },
  { slug: 'sidebar', referenceDirectory: 'Sidebar', title: 'Sidebar' },
] as const;

export type PreviewSlug = (typeof PREVIEW_CATALOG)[number]['slug'];

export function isPreviewSlug(value: string): value is PreviewSlug {
  return PREVIEW_CATALOG.some((entry) => entry.slug === value);
}
