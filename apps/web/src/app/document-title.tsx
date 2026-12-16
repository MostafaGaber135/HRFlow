// The browser tab says which page is open, in the current language: "Dashboard · HRFlow".
// Rendered once in the root route; every path with a name of its own is listed here or in the navigation.
import { useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { knownLabelFor, REQUEST_DETAIL_PATH } from '@/features/shell/navigation';

const AUTH_TITLES = {
  '/login': 'auth:signIn',
  '/signup': 'auth:createCompany',
  '/forgot-password': 'auth:forgotTitle',
  '/reset-password': 'auth:resetTitle',
  '/accept-invite': 'auth:inviteTitle',
} as const;

function isAuthPath(pathname: string): pathname is keyof typeof AUTH_TITLES {
  return pathname in AUTH_TITLES;
}

function usePageName(): string | undefined {
  const { t } = useTranslation(['shell', 'auth', 'designSystem']);
  const pathname = useRouterState({
    select: (state) => (state.resolvedLocation ?? state.location).pathname,
  });
  if (isAuthPath(pathname)) return t(AUTH_TITLES[pathname]);
  if (REQUEST_DETAIL_PATH.test(pathname)) return t('shell:requestDetails');
  if (pathname.startsWith('/design-system')) return t('designSystem:title');
  const label = knownLabelFor(pathname);
  return label ? t(`shell:${label}`) : undefined;
}

export function DocumentTitle() {
  const name = usePageName();
  useEffect(() => {
    document.title = name ? `${name} · HRFlow` : 'HRFlow';
  }, [name]);
  return null;
}
