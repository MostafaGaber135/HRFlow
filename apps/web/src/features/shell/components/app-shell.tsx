// Signed-in layout from the prototype `shell`: sidebar | (top bar, scrolling main, phone bottom bar).
// Only <main> scrolls; it is positioned so hidden absolute controls (file inputs) cannot stretch the document.
// The page title comes from the menu item that matches the current path, or names the opened leave request.
import { Outlet, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AvatarPictures } from '@/components/ui/avatar-pictures';
import { DemoBanner } from '@/features/demo/components/demo-banner';
import { loadPicture, usePictureVersions } from '@/features/profile/api/profile-api';
import { UnsavedChangesGuard } from '@/features/unsaved-changes/unsaved-changes-guard';
import { useSidebarCollapsed } from '../hooks/use-sidebar-collapsed';
import { labelForPathname, PROFILE_PATH, REQUEST_DETAIL_PATH } from '../navigation';
import { AppSidebar } from './app-sidebar';
import { BottomBar } from './bottom-bar';
import { TopBar } from './top-bar';

const NO_PICTURES = {};

function usePageTitle(): string {
  const { t } = useTranslation('shell');
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname === PROFILE_PATH) return t('profile');
  return t(REQUEST_DETAIL_PATH.test(pathname) ? 'requestDetails' : labelForPathname(pathname));
}

/** Pictures of the whole company, for every avatar below. */
function CompanyPictures({ children }: { children: ReactNode }) {
  const versions = usePictureVersions();
  return (
    <AvatarPictures versions={versions ?? NO_PICTURES} load={loadPicture}>
      {children}
    </AvatarPictures>
  );
}

/** The first Tab stop of every page: past the menu and the top bar, straight to the content. */
function SkipLink() {
  const { t } = useTranslation('shell');
  return (
    <a
      href="#main"
      onClick={(event) => {
        // Moves the focus only: the address, and with it Back, stays as it is.
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}
      className="sr-only rounded-md bg-primary px-4 py-2.5 text-ui font-semibold text-primary-fg focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-70 focus:px-4 focus:py-2.5"
    >
      {t('skipToContent')}
    </a>
  );
}

export function AppShell() {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const title = usePageTitle();
  return (
    <CompanyPictures>
      <UnsavedChangesGuard />
      <SkipLink />
      <div className="safe-x safe-top relative flex h-dvh overflow-clip bg-surface">
        <AppSidebar collapsed={collapsed} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar title={title} onToggleSidebar={toggleCollapsed} />
          <DemoBanner />
          <main
            id="main"
            tabIndex={-1}
            className="relative min-h-0 flex-1 overflow-auto bg-bg px-8 outline-none pt-6 pb-10 max-phone:px-3.5 max-phone:pt-4 max-phone:pb-6"
          >
            <div className="mx-auto max-w-page">
              <Outlet />
            </div>
          </main>
          <BottomBar />
        </div>
      </div>
    </CompanyPictures>
  );
}
