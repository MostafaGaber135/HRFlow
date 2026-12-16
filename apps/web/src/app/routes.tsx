// Auth and signed-in routes. /login and /signup send a signed-in user to their first screen; the "app"
// layout restores the session from the refresh cookie first; each page then needs its menu item's permission.
import { createRoute, redirect, useParams, useSearch, type AnyRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ensureSession } from '@/features/auth/api/auth-api';
import { SignInPage } from '@/features/auth/pages/sign-in-page';
import { SignUpPage } from '@/features/auth/pages/sign-up-page';
import { safeRedirectPath } from '@/features/auth/redirect';
import {
  RequestDetailPage,
  type RequestListPath,
} from '@/features/leave/pages/request-detail-page';
import { AppShell } from '@/features/shell/components/app-shell';
import { useSessionStore } from '@/features/auth/session-store';
import { canAny } from '@/features/authorization/can';
import {
  homePathFor,
  permissionsForPath,
  type AppPath,
  type ShellLabelKey,
} from '@/features/shell/navigation';
import { UpcomingPage } from '@/features/shell/pages/upcoming-page';

const FALLBACK_PATH = '/home';

async function redirectSignedIn(): Promise<void> {
  const session = await ensureSession();
  if (session) throw redirect({ to: homePathFor(session.user.permissions) ?? FALLBACK_PATH });
}

export function createAuthRoutes<Root extends AnyRoute>(rootRoute: Root) {
  const signIn = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
      redirect: safeRedirectPath(search.redirect),
    }),
    beforeLoad: redirectSignedIn,
    component: function SignInRoute() {
      const { redirect: target } = useSearch({ strict: false });
      return <SignInPage redirect={safeRedirectPath(target)} />;
    },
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
  component: () => ReactNode,
) {
  return createRoute({
    getParentRoute: () => layout,
    path,
    beforeLoad: requirePermissionFor(path),
    component,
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
    component: function RequestDetailRoute() {
      const { requestId } = useParams({ strict: false });
      return <RequestDetailPage requestId={requestId ?? ''} list={list} />;
    },
  });
}

export function createUpcomingRoute<Layout extends AnyRoute, const Path extends AppPath>(
  layout: Layout,
  path: Path,
  titleKey: ShellLabelKey,
  phase: number,
) {
  return createRoute({
    getParentRoute: () => layout,
    path,
    beforeLoad: requirePermissionFor(path),
    component: function UpcomingRoute() {
      return <UpcomingPage titleKey={titleKey} phase={phase} />;
    },
  });
}
