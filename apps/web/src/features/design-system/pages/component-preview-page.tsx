// One replica page per design preview (/design-system/$slug?theme=light|dark), laid out exactly like the
// reference preview.html so Playwright can diff the two screenshots pixel by pixel.
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, type ComponentType } from 'react';
import { useTheme, type Theme } from '@/app/providers/theme-provider';
import { BadgesPreview } from '../components/previews/badges-preview';
import { ButtonsPreview } from '../components/previews/buttons-preview';
import { DataTablePreview } from '../components/previews/data-table-preview';
import { InputsPreview } from '../components/previews/inputs-preview';
import { ModalPreview } from '../components/previews/modal-preview';
import { SidebarPreview } from '../components/previews/sidebar-preview';
import { ToastPreview } from '../components/previews/toast-preview';
import { isPreviewSlug, type PreviewSlug } from '../preview-catalog';

const PREVIEWS: Record<PreviewSlug, ComponentType> = {
  buttons: ButtonsPreview,
  inputs: InputsPreview,
  badges: BadgesPreview,
  'data-table': DataTablePreview,
  modal: ModalPreview,
  toast: ToastPreview,
  sidebar: SidebarPreview,
};

interface ComponentPreviewPageProps {
  slug: PreviewSlug;
  theme?: Theme;
}

export function ComponentPreviewPage({ slug, theme }: ComponentPreviewPageProps) {
  const { setTheme } = useTheme();
  useEffect(() => {
    if (theme) setTheme(theme);
  }, [theme, setTheme]);

  const Preview = PREVIEWS[slug];
  return (
    <div dir="ltr" className="min-h-screen bg-bg p-5" data-testid="preview-root">
      <Preview />
    </div>
  );
}

const previewRoute = getRouteApi('/design-system/$slug');

/** Route entry, code-split from the main bundle; the route's beforeLoad already rejects unknown slugs. */
export function ComponentPreviewRoutePage() {
  const { slug } = previewRoute.useParams();
  const { theme } = previewRoute.useSearch();
  return isPreviewSlug(slug) ? <ComponentPreviewPage slug={slug} theme={theme} /> : null;
}
