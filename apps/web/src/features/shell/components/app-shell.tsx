// Signed-in layout from the prototype `shell`: sidebar | (top bar, scrolling main, phone bottom bar).
// Only <main> scrolls; it is positioned so hidden absolute controls (file inputs) cannot stretch the document.
// The page title comes from the menu item that matches the current path, or names the opened leave request.
import { Outlet, useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useSidebarCollapsed } from '../hooks/use-sidebar-collapsed';
import { labelForPathname } from '../navigation';
import { AppSidebar } from './app-sidebar';
import { BottomBar } from './bottom-bar';
import { TopBar } from './top-bar';

const REQUEST_DETAIL_PATH = /^\/(requests|approvals)\/./;

function usePageTitle(): string {
  const { t } = useTranslation('shell');
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return t(REQUEST_DETAIL_PATH.test(pathname) ? 'requestDetails' : labelForPathname(pathname));
}

export function AppShell() {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const title = usePageTitle();
  return (
    <div className="relative flex h-dvh overflow-clip">
      <AppSidebar collapsed={collapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title={title} onToggleSidebar={toggleCollapsed} />
        <main
          id="main"
          className="relative min-h-0 flex-1 overflow-auto px-8 pt-6 pb-10 max-phone:px-3.5 max-phone:pt-4 max-phone:pb-6"
        >
          <div className="mx-auto max-w-page">
            <Outlet />
          </div>
        </main>
        <BottomBar />
      </div>
    </div>
  );
}
