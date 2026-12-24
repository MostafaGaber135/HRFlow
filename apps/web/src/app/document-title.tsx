// The browser tab says which page is open, in the current language: "Dashboard · HRFlow".
// Rendered once in the root route; every path with a name of its own is listed here or in the navigation.
import { useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  knownLabelFor,
  MY_MONTH_PATH,
  PAYSLIP_PATH,
  PROFILE_PATH,
  REQUEST_DETAIL_PATH,
} from '@/features/shell/navigation';

const PUBLIC_TITLES = {
  '/login': 'auth:signIn',
  '/signup': 'auth:createCompany',
  '/forgot-password': 'auth:forgotTitle',
  '/accept-invite': 'auth:inviteTitle',
  '/not-me': 'auth:notMeTitle',
  '/terms': 'legal:termsTitle',
  '/privacy': 'legal:privacyTitle',
} as const;

function isPublicPath(pathname: string): pathname is keyof typeof PUBLIC_TITLES {
  return pathname in PUBLIC_TITLES;
}

function usePageName(): string | undefined {
  const { t } = useTranslation(['shell', 'auth', 'legal', 'designSystem']);
  const pathname = useRouterState({
    select: (state) => (state.resolvedLocation ?? state.location).pathname,
  });
  if (isPublicPath(pathname)) return t(PUBLIC_TITLES[pathname]);
  if (pathname === PROFILE_PATH) return t('shell:profile');
  if (pathname === MY_MONTH_PATH) return t('shell:myMonth');
  if (PAYSLIP_PATH.test(pathname)) return t('shell:payslip');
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
