// Signed-in layout from the prototype `shell`: sidebar | (top bar, scrolling main, phone bottom bar).
// The page title comes from the menu item that matches the current path.
import { Outlet, useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useSidebarCollapsed } from '../hooks/use-sidebar-collapsed';
import { useSignedInUser } from '../hooks/use-signed-in-user';
import { navigationFor } from '../navigation';
import { AppSidebar } from './app-sidebar';
import { BottomBar } from './bottom-bar';
import { TopBar } from './top-bar';

function usePageTitle(): string {
  const { t } = useTranslation('shell');
  const { user } = useSignedInUser();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const item = navigationFor(user.permissions)
    .flatMap((group) => group.items)
    .find((candidate) => pathname.startsWith(candidate.path));
  return t(item?.labelKey ?? 'home');
}

export function AppShell() {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const title = usePageTitle();
  return (
    <div className="relative flex h-dvh">
      <AppSidebar collapsed={collapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title={title} onToggleSidebar={toggleCollapsed} />
        <main
          id="main"
          className="flex-1 overflow-auto px-8 pt-6 pb-10 max-phone:px-3.5 max-phone:pt-4 max-phone:pb-6"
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
