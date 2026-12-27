// Application routes (TanStack Router, code-based): sign-in/sign-up, the signed-in shell and its destinations.
// /design-system and /design-system/$slug are development tools, left out of production builds.
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  notFound,
  Outlet,
} from '@tanstack/react-router';
import { SplashScreen } from '@/components/hr/splash-screen';
import { Toaster } from '@/components/ui/toast';
import { DocumentTitle } from './document-title';
import { NotFoundPage, RouteErrorPage } from './pages/route-problem-pages';
import * as pages from './lazy-pages';
import { LanguageSync } from '@/features/preferences/use-language';
import { isPreviewSlug } from '@/features/design-system/preview-catalog';
import { THEMES, type Theme } from './providers/theme-provider';
import {
  createAppLayoutRoute,
  createAuthRoutes,
  createEditRequestRoute,
  createPageRoute,
  createLegalRoutes,
  createMyMonthRoute,
  createPasswordRoutes,
  createPayrollRunRoute,
  createPayslipRoute,
  createProfileRoute,
  createRequestRoute,
} from './routes';

const DESIGN_SYSTEM_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DESIGN_SYSTEM === 'true';

const rootRoute = createRootRoute({
  component: () => (
    <>
      <DocumentTitle />
      <LanguageSync />
      <Outlet />
      <Toaster />
    </>
  ),
});

const authRoutes = createAuthRoutes(rootRoute);
const appLayoutRoute = createAppLayoutRoute(rootRoute);
const appPageRoutes = [
  createPageRoute(appLayoutRoute, '/home', pages.HomePage),
  createPageRoute(appLayoutRoute, '/leave/new', pages.NewLeavePage),
  createPageRoute(appLayoutRoute, '/requests', pages.MyRequestsPage),
  createRequestRoute(appLayoutRoute, '/requests'),
  createEditRequestRoute(appLayoutRoute),
  createPageRoute(appLayoutRoute, '/leave/balances', pages.MyBalancesPage),
  createPageRoute(appLayoutRoute, '/dashboard', pages.DashboardPage),
  createPageRoute(appLayoutRoute, '/approvals', pages.ApprovalsPage),
  createRequestRoute(appLayoutRoute, '/approvals'),
  createPageRoute(appLayoutRoute, '/team', pages.TeamAttendancePage),
  createPageRoute(appLayoutRoute, '/reports', pages.ReportsPage),
  createPageRoute(appLayoutRoute, '/admin/employees', pages.EmployeesPage),
  createPageRoute(appLayoutRoute, '/admin/roles', pages.RolesPermissionsPage),
  createPageRoute(appLayoutRoute, '/admin/settings', pages.CompanySettingsPage),
  createPageRoute(appLayoutRoute, '/admin/audit', pages.AuditPage),
  createProfileRoute(appLayoutRoute),
  createPageRoute(appLayoutRoute, '/admin/payroll', pages.PayrollPage),
  createPayrollRunRoute(appLayoutRoute),
  createMyMonthRoute(appLayoutRoute),
  createPayslipRoute(appLayoutRoute),
] as const;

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
  ...authRoutes,
  ...createPasswordRoutes(rootRoute),
  ...createLegalRoutes(rootRoute),
  appLayoutRoute.addChildren(appPageRoutes),
  designSystemRoute.addChildren([designSystemIndexRoute, componentPreviewRoute]),
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  // The first page is waited for behind the splash of index.html: a second one on top would start its movement again.
  // From then on (boot-splash.ts) a page that takes long gets this one, for long enough not to flicker.
  defaultPendingMs: Infinity,
  defaultPendingMinMs: 300,
  defaultPendingComponent: SplashScreen,
  defaultErrorComponent: RouteErrorPage,
  defaultNotFoundComponent: NotFoundPage,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
