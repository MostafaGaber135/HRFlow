// Application routes (TanStack Router, code-based). Phase 2 adds the auth and app-shell route trees here.
// /design-system and /design-system/$slug are development tools, left out of production builds.
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  notFound,
  Outlet,
} from '@tanstack/react-router';
import { Toaster } from '@/components/ui/toast';
import { isPreviewSlug } from '@/features/design-system/preview-catalog';
import { THEMES, type Theme } from './providers/theme-provider';
import { App } from './App';

const DESIGN_SYSTEM_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DESIGN_SYSTEM === 'true';

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Toaster />
    </>
  ),
});

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: App });

const designSystemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/design-system',
  beforeLoad: () => {
    if (!DESIGN_SYSTEM_ENABLED) throw notFound();
  },
});

const designSystemIndexRoute = createRoute({
  getParentRoute: () => designSystemRoute,
  path: '/',
  component: lazyRouteComponent(
    () => import('@/features/design-system/pages/design-system-page'),
    'DesignSystemPage',
  ),
});

function parseTheme(value: unknown): Theme | undefined {
  return THEMES.find((theme) => theme === value);
}

const componentPreviewRoute = createRoute({
  getParentRoute: () => designSystemRoute,
  path: '$slug',
  validateSearch: (search: Record<string, unknown>): { theme?: Theme } => ({
    theme: parseTheme(search.theme),
  }),
  beforeLoad: ({ params }) => {
    if (!isPreviewSlug(params.slug)) throw notFound();
  },
  component: lazyRouteComponent(
    () => import('@/features/design-system/pages/component-preview-page'),
    'ComponentPreviewRoutePage',
  ),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  designSystemRoute.addChildren([designSystemIndexRoute, componentPreviewRoute]),
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
