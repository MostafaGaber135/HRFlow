// Auth and signed-in routes. /login and /signup send a signed-in user to their first screen; the "app"
// layout restores the session from the refresh cookie first. Per-route permission gating arrives in phase 3.
import { createRoute, redirect, useSearch, type AnyRoute } from '@tanstack/react-router';
import { ensureSession } from '@/features/auth/api/auth-api';
import { SignInPage } from '@/features/auth/pages/sign-in-page';
import { SignUpPage } from '@/features/auth/pages/sign-up-page';
import { safeRedirectPath } from '@/features/auth/redirect';
import { AppShell } from '@/features/shell/components/app-shell';
import { homePathFor, type AppPath, type ShellLabelKey } from '@/features/shell/navigation';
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

export function createUpcomingRoute<Layout extends AnyRoute, const Path extends AppPath>(
  layout: Layout,
  path: Path,
  titleKey: ShellLabelKey,
  phase: number,
) {
  return createRoute({
    getParentRoute: () => layout,
    path,
    component: function UpcomingRoute() {
      return <UpcomingPage titleKey={titleKey} phase={phase} />;
    },
  });
}
