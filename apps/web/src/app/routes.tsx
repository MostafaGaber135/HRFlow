// Auth and signed-in routes. /login and /signup send a signed-in user to their first screen; the "app"
// layout restores the session from the refresh cookie first; each page then needs its menu item's permission.
import {
  emailSchema,
  inviteTokenSchema,
  payrollMonthSchema,
  signInAlertSchema,
  type DemoStatus,
  type Session,
} from '@hrflow/shared';
import {
  createRoute,
  redirect,
  useParams,
  useRouterState,
  useSearch,
  type AnyRoute,
  type RouteComponent,
} from '@tanstack/react-router';
import { SplashScreen } from '@/components/hr/splash-screen';
import { ensureSession } from '@/features/auth/api/auth-api';
import type {
  PasswordHistoryState,
  PasswordPath,
} from '@/features/auth/pages/password-by-code-page';
import type { NotMeHistoryState } from '@/features/auth/pages/not-me-page';
import { safeRedirectPath } from '@/features/auth/redirect';
import type { RequestListPath } from '@/features/leave/pages/request-detail-page';
import { useSessionStore } from '@/features/auth/session-store';
import { canAny } from '@/features/authorization/can';
import { demoStatusQuery } from '@/features/demo/api/demo-api';
import { apiMaySleep, serverAnswered } from '@/lib/wake-up';
import {
  homePathFor,
  MY_MONTH_PATH,
  permissionsForPath,
  PROFILE_PATH,
  type AppPath,
} from '@/features/shell/navigation';

import { queryClient } from './query-client';
import {
  AppShell,
  LegalPage,
  MyMonthPage,
  NotMePage,
  PasswordByCodePage,
  PayrollRunPage,
  PayslipPage,
  ProfilePage,
  EditLeavePage,
  RequestDetailPage,
  SignInPage,
  SignUpPage,
} from './lazy-pages';
import { NoAccessError } from './no-access';
import { NoAnswerError } from './no-answer';

const FALLBACK_PATH = '/home';

type LazyPage = Pick<typeof SignInPage, 'preload'>;

/**
 * A route that hands props to a lazy page. The router loads what a route's component can preload before showing it;
 * without this the page would be fetched while rendering, which React warns about.
 */
function withPage<Component extends RouteComponent>(page: LazyPage, component: Component) {
  return Object.assign(component, { preload: async () => page.preload?.() });
}

/** Inside the shell only the page part waits; the menu stays usable. */
function PagePending() {
  return <SplashScreen area />;
}

/** A build whose server may be asleep has waited for it by now; without an answer no page can be chosen. */
function requireAnswer(): void {
  if (apiMaySleep() && !serverAnswered()) throw new NoAnswerError();
}

/** Null when nobody is signed in. */
async function currentSession(): Promise<Session | null> {
  const session = await ensureSession();
  if (useSessionStore.getState().status === 'unknown') requireAnswer();
  return session;
}

/** What a free demo offers. Asked only in a build for such a host, and before the page opens, so nothing on it jumps. */
async function demoStatus(): Promise<DemoStatus | undefined> {
  if (!apiMaySleep()) return undefined;
  const status = await queryClient
    .query({ ...demoStatusQuery, staleTime: 'static' })
    .catch(() => undefined);
  if (!status) requireAnswer();
  return status;
}

/** A free demo sends no e-mail, so pages that wait for a code lead to sign-in. */
async function needsAccountMail(): Promise<void> {
  const status = await demoStatus();
  if (status?.accountMail === false) throw redirect({ to: '/login', replace: true });
}

async function redirectSignedIn(): Promise<void> {
  const session = await currentSession();
  if (session) throw redirect({ to: homePathFor(session.user.permissions) ?? FALLBACK_PATH });
}

/** Forgotten passwords and invites. Open to everyone, also while somebody is signed in on this browser. */
export function createPasswordRoutes<Root extends AnyRoute>(rootRoute: Root) {
  // Where links in e-mails from before the codes lead; their secrets no longer open anything.
  const formerResetLink = createRoute({
    getParentRoute: () => rootRoute,
    path: '/reset-password',
    beforeLoad: () => {
      throw redirect({ to: '/forgot-password', replace: true });
    },
  });
  // "This wasn't me" from the new-sign-in e-mail: the token moves from the address bar into this tab's history.
  const notMe = createRoute({
    getParentRoute: () => rootRoute,
    path: '/not-me',
    beforeLoad: async ({ location }) => {
      await needsAccountMail();
      if (!location.hash) return;
      const parsed = signInAlertSchema.shape.token.safeParse(location.hash);
      const state: NotMeHistoryState = { notMeToken: parsed.success ? parsed.data : undefined };
      throw redirect({ to: '/not-me', replace: true, state: state as object });
    },
    component: NotMePage,
  });
  return [
    createPasswordRoute(rootRoute, '/forgot-password'),
    createPasswordRoute(rootRoute, '/accept-invite'),
    formerResetLink,
    notMe,
  ] as const;
}

function addressIn(hash: string): string {
  try {
    return emailSchema.catch('').parse(decodeURIComponent(hash));
  } catch {
    return '';
  }
}

/** The invite token after "#"; anything else leaves none, and the page says the link does not work. */
function tokenIn(hash: string): string | undefined {
  const parsed = inviteTokenSchema.safeParse(hash);
  return parsed.success ? parsed.data : undefined;
}

/** Opened from an e-mail, the address after "#" moves out of the address bar into this tab's history entry. */
function createPasswordRoute<Root extends AnyRoute, const Path extends PasswordPath>(
  rootRoute: Root,
  path: Path,
) {
  return createRoute({
    getParentRoute: () => rootRoute,
    path,
    beforeLoad: async ({ location }) => {
      await needsAccountMail();
      if (!location.hash) return;
      const state: PasswordHistoryState =
        path === '/accept-invite'
          ? { inviteToken: tokenIn(location.hash) }
          : { email: addressIn(location.hash) };
      throw redirect({ to: path, replace: true, state: state as object });
    },
    component: withPage(PasswordByCodePage, function PasswordRoute() {
      // A second mail opened in the same tab starts over with its own address or invite.
      const key = useRouterState({
        select: ({ location }) => {
          const state = location.state as PasswordHistoryState;
          return state.inviteToken ?? state.email;
        },
      });
      return <PasswordByCodePage key={key} path={path} />;
    }),
  });
}

/** Terms and privacy: public pages, linked from the sign-up form. */
export function createLegalRoutes<Root extends AnyRoute>(rootRoute: Root) {
  const terms = createRoute({
    getParentRoute: () => rootRoute,
    path: '/terms',
    component: withPage(LegalPage, () => <LegalPage page="terms" />),
  });
  const privacy = createRoute({
    getParentRoute: () => rootRoute,
    path: '/privacy',
    component: withPage(LegalPage, () => <LegalPage page="privacy" />),
  });
  return [terms, privacy] as const;
}

export function createAuthRoutes<Root extends AnyRoute>(rootRoute: Root) {
  const signIn = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
      redirect: safeRedirectPath(search.redirect),
    }),
    beforeLoad: async () => {
      await Promise.all([redirectSignedIn(), demoStatus()]);
    },
    component: withPage(SignInPage, function SignInRoute() {
      const { redirect: target } = useSearch({ strict: false });
      return <SignInPage redirect={safeRedirectPath(target)} />;
    }),
  });
  const signUp = createRoute({
    getParentRoute: () => rootRoute,
    path: '/signup',
    beforeLoad: async () => {
      await redirectSignedIn();
      await needsAccountMail();
    },
    component: SignUpPage,
  });
  const index = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    beforeLoad: async () => {
      await redirectSignedIn();
      throw redirect({ to: '/login' });
    },
  });
  return [index, signIn, signUp] as const;
}

export function createAppLayoutRoute<Root extends AnyRoute>(rootRoute: Root) {
  return createRoute({
    getParentRoute: () => rootRoute,
    id: 'app',
    beforeLoad: async ({ location }) => {
      const session = await currentSession();
      if (!session) throw redirect({ to: '/login', search: { redirect: location.pathname } });
    },
    component: AppShell,
  });
}

/**
 * Without the page's permission: "You don't have access", inside the app. Somebody who may open no page at all goes to
 * sign-in. The API refuses the data regardless.
 */
export function requirePermissionFor(path: AppPath): () => void {
  const required = permissionsForPath(path);
  return () => {
    const permissions = useSessionStore.getState().session?.user.permissions;
    if (canAny(permissions, required)) return;
    if (!permissions || !homePathFor(permissions)) throw redirect({ to: '/login' });
    throw new NoAccessError();
  };
}

export function createPageRoute<Layout extends AnyRoute, const Path extends AppPath>(
  layout: Layout,
  path: Path,
  component: RouteComponent,
) {
  return createRoute({
    getParentRoute: () => layout,
    path,
    beforeLoad: requirePermissionFor(path),
    pendingComponent: PagePending,
    component,
  });
}

/** The signed-in person's own page: no permission is needed, only a session. */
export function createProfileRoute<Layout extends AnyRoute>(layout: Layout) {
  return createRoute({
    getParentRoute: () => layout,
    path: PROFILE_PATH,
    pendingComponent: PagePending,
    component: ProfilePage,
  });
}

/** Your own month: no permission is needed. A notification opens it on the month it is about. */
export function createMyMonthRoute<Layout extends AnyRoute>(layout: Layout) {
  return createRoute({
    getParentRoute: () => layout,
    path: MY_MONTH_PATH,
    validateSearch: (search: Record<string, unknown>): { month?: string } => ({
      month: payrollMonthSchema.safeParse(search.month).data,
    }),
    pendingComponent: PagePending,
    component: withPage(MyMonthPage, function MyMonthRoute() {
      const { month } = useSearch({ strict: false });
      return <MyMonthPage key={month} initialMonth={month} />;
    }),
  });
}

/** Your own payslip, or anybody's for those who see payroll; the server decides which. */
export function createPayslipRoute<Layout extends AnyRoute>(layout: Layout) {
  return createRoute({
    getParentRoute: () => layout,
    path: '/payslips/$payslipId',
    pendingComponent: PagePending,
    component: withPage(PayslipPage, function PayslipRoute() {
      const { payslipId } = useParams({ strict: false });
      return <PayslipPage payslipId={payslipId ?? ''} />;
    }),
  });
}

/** One month's payroll, with the permission and menu item of the payroll page. */
export function createPayrollRunRoute<Layout extends AnyRoute>(layout: Layout) {
  return createRoute({
    getParentRoute: () => layout,
    path: '/admin/payroll/$runId',
    beforeLoad: requirePermissionFor('/admin/payroll'),
    pendingComponent: PagePending,
    component: withPage(PayrollRunPage, function PayrollRunRoute() {
      const { runId } = useParams({ strict: false });
      return <PayrollRunPage key={runId} runId={runId ?? ''} />;
    }),
  });
}

/** One leave request under the list it is opened from, which gives it its permission, menu item and Back link. */
export function createRequestRoute<Layout extends AnyRoute, const List extends RequestListPath>(
  layout: Layout,
  list: List,
) {
  return createRoute({
    getParentRoute: () => layout,
    path: `${list}/$requestId`,
    beforeLoad: requirePermissionFor(list),
    pendingComponent: PagePending,
    component: withPage(RequestDetailPage, function RequestDetailRoute() {
      const { requestId } = useParams({ strict: false });
      return <RequestDetailPage requestId={requestId ?? ''} list={list} />;
    }),
  });
}

/** Your own draft on the request form. */
export function createEditRequestRoute<Layout extends AnyRoute>(layout: Layout) {
  return createRoute({
    getParentRoute: () => layout,
    path: '/requests/$requestId/edit',
    beforeLoad: requirePermissionFor('/requests'),
    pendingComponent: PagePending,
    component: withPage(EditLeavePage, function EditRequestRoute() {
      const { requestId } = useParams({ strict: false });
      return <EditLeavePage requestId={requestId ?? ''} />;
    }),
  });
}
