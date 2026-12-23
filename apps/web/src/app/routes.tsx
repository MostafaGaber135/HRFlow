// Auth and signed-in routes. /login and /signup send a signed-in user to their first screen; the "app"
// layout restores the session from the refresh cookie first; each page then needs its menu item's permission.
import { emailSchema, inviteTokenSchema, signInAlertSchema } from '@hrflow/shared';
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
import {
  homePathFor,
  permissionsForPath,
  PROFILE_PATH,
  type AppPath,
} from '@/features/shell/navigation';

import {
  AppShell,
  LegalPage,
  NotMePage,
  PasswordByCodePage,
  ProfilePage,
  EditLeavePage,
  RequestDetailPage,
  SignInPage,
  SignUpPage,
} from './lazy-pages';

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

async function redirectSignedIn(): Promise<void> {
  const session = await ensureSession();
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
    beforeLoad: ({ location }) => {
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
    beforeLoad: ({ location }) => {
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
    beforeLoad: redirectSignedIn,
    component: withPage(SignInPage, function SignInRoute() {
      const { redirect: target } = useSearch({ strict: false });
      return <SignInPage redirect={safeRedirectPath(target)} />;
    }),
  });
  const signUp = createRoute({
    getParentRoute: () => rootRoute,
    path: '/signup',
    beforeLoad: redirectSignedIn,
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
      const session = await ensureSession();
      if (!session) throw redirect({ to: '/login', search: { redirect: location.pathname } });
    },
    component: AppShell,
  });
}

/**
 * Sends a user without the page's permission to their own first screen. The design has no "no access" screen:
 * like its menus, a user only ever sees the destinations they may use. The API refuses the data regardless.
 */
export function requirePermissionFor(path: AppPath): () => void {
  const required = permissionsForPath(path);
  return () => {
    const permissions = useSessionStore.getState().session?.user.permissions;
    if (canAny(permissions, required)) return;
    const home = permissions ? homePathFor(permissions) : undefined;
    throw redirect({ to: home && home !== path ? home : '/login' });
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
