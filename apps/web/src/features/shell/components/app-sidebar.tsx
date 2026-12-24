// Desktop sidebar: brand with company name, the permission-based menu, the signed-in person and sign-out.
// Hidden on phones, where BottomBar takes over.
import { Link, useRouterState } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  NavItem,
  NavItemContent,
  NavLabel,
  Sidebar,
  SidebarBrand,
  SidebarMenu,
  SidebarUser,
  useSidebar,
} from '@/components/ui/sidebar';
import { useSignOut } from '@/features/auth/hooks/use-auth-actions';
import { useApprovalsCount } from '../hooks/use-approvals-count';
import { useSignedInUser } from '../hooks/use-signed-in-user';
import { navigationFor, type NavItem as NavEntry } from '../navigation';

interface SidebarLinkProps {
  item: NavEntry;
  active: boolean;
  count?: number;
}

function SidebarLink({ item, active, count }: SidebarLinkProps) {
  const { t } = useTranslation('shell');
  const { collapsed } = useSidebar();
  const label = t(item.labelKey);
  return (
    <NavItem asChild icon={item.icon} label={label} active={active}>
      <Link to={item.path}>
        <NavItemContent icon={item.icon} label={label} count={count} collapsed={collapsed} />
      </Link>
    </NavItem>
  );
}

export function AppSidebar({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation('shell');
  const { user, name, roleName, companyName } = useSignedInUser();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const approvals = useApprovalsCount();
  const signOut = useSignOut();
  return (
    <Sidebar collapsed={collapsed} aria-label={t('mainNavigation')} className="max-phone:hidden">
      <SidebarBrand name="HRFlow" subtitle={companyName} />
      <SidebarMenu>
        {navigationFor(user.permissions).map((group) => (
          <div key={group.labelKey ?? 'main'} className="contents">
            {group.labelKey ? <NavLabel>{t(group.labelKey)}</NavLabel> : null}
            {group.items.map((item) => (
              <SidebarLink
                key={item.path}
                item={item}
                active={pathname.startsWith(item.path)}
                count={item.path === '/approvals' ? approvals : undefined}
              />
            ))}
          </div>
        ))}
      </SidebarMenu>
      <SidebarUser name={name} roleName={roleName} seed={user.id} />
      <NavItem
        icon={LogOut}
        iconDirectional
        label={t('signOut')}
        onClick={() => {
          signOut.mutate();
        }}
      />
    </Sidebar>
  );
}
