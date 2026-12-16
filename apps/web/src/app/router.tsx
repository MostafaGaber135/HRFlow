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
import { Toaster } from '@/components/ui/toast';
import { isPreviewSlug } from '@/features/design-system/preview-catalog';
import { THEMES, type Theme } from './providers/theme-provider';
import { HomePage } from '@/features/attendance/pages/home-page';
import { DashboardPage } from '@/features/dashboard/pages/dashboard-page';
import { TeamAttendancePage } from '@/features/attendance/pages/team-attendance-page';
import { EmployeesPage } from '@/features/employees/pages/employees-page';
import { ApprovalsPage } from '@/features/leave/pages/approvals-page';
import { MyRequestsPage } from '@/features/leave/pages/my-requests-page';
import { NewLeavePage } from '@/features/leave/pages/new-leave-page';
import { RolesPermissionsPage } from '@/features/roles/pages/roles-permissions-page';
import {
  createAppLayoutRoute,
  createAuthRoutes,
  createPageRoute,
  createPasswordRoutes,
  createRequestRoute,
} from './routes';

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

/** Loaded on demand: the chart and map libraries are large and most people never open these screens. */
const ReportsPage = lazyRouteComponent(
  () => import('@/features/reports/pages/reports-page'),
  'ReportsPage',
);
const CompanySettingsPage = lazyRouteComponent(
  () => import('@/features/settings/pages/company-settings-page'),
  'CompanySettingsPage',
);

const authRoutes = createAuthRoutes(rootRoute);
const appLayoutRoute = createAppLayoutRoute(rootRoute);
const appPageRoutes = [
  createPageRoute(appLayoutRoute, '/home', HomePage),
  createPageRoute(appLayoutRoute, '/leave/new', NewLeavePage),
  createPageRoute(appLayoutRoute, '/requests', MyRequestsPage),
  createRequestRoute(appLayoutRoute, '/requests'),
  createPageRoute(appLayoutRoute, '/dashboard', DashboardPage),
  createPageRoute(appLayoutRoute, '/approvals', ApprovalsPage),
  createRequestRoute(appLayoutRoute, '/approvals'),
  createPageRoute(appLayoutRoute, '/team', TeamAttendancePage),
  createPageRoute(appLayoutRoute, '/reports', ReportsPage),
  createPageRoute(appLayoutRoute, '/admin/employees', EmployeesPage),
  createPageRoute(appLayoutRoute, '/admin/roles', RolesPermissionsPage),
  createPageRoute(appLayoutRoute, '/admin/settings', CompanySettingsPage),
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
  appLayoutRoute.addChildren(appPageRoutes),
  designSystemRoute.addChildren([designSystemIndexRoute, componentPreviewRoute]),
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
