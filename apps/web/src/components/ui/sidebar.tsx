// Primary navigation from bundle.css `sidebar` / `nav-item`: 248px at the inline start, 72px collapsed rail.
// Items come from permissions, never role names; the active item gets aria-current="page". Rows tighten on short
// windows (laptops at 720px) so the longest menu and the sign-out row still fit without a second scrollbar.
import type { LucideIcon } from 'lucide-react';
import { Slot } from 'radix-ui';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Avatar } from './avatar';
import { BrandMark } from './brand-mark';
import { formatCount, IconWithCount } from './count-badge';
import { Icon } from './icon';

const SidebarContext = createContext({ collapsed: false });

type SidebarProps = ComponentProps<'nav'> & { collapsed?: boolean };

export function Sidebar({ collapsed = false, className, ...props }: SidebarProps) {
  return (
    <SidebarContext.Provider value={{ collapsed }}>
      <nav
        data-slot="sidebar"
        data-collapsed={collapsed || undefined}
        className={cn(
          'flex w-sidebar shrink-0 flex-col gap-1 short:gap-0.5 border-e border-border bg-surface px-3 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] squat:pt-2 squat:pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] transition-[width] duration-150',
          collapsed && 'w-sidebar-rail items-center',
          className,
        )}
        {...props}
      />
    </SidebarContext.Provider>
  );
}

interface SidebarBrandProps {
  name: string;
  /** Company name under the product name in the app sidebar. */
  subtitle?: string;
  className?: string;
}

/** Collapsed state of the surrounding Sidebar, for content rendered through NavItem asChild. */
export function useSidebar() {
  return useContext(SidebarContext);
}

export function SidebarBrand({ name, subtitle, className }: SidebarBrandProps) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <div className={cn('flex flex-none items-center gap-2.5 px-2 pt-1 pb-4 short:pb-3', className)}>
      <BrandMark />
      {collapsed ? null : (
        <div className="grid min-w-0 leading-[1.2]">
          <b className="text-brand leading-[1.2]">{name}</b>
          {subtitle ? (
            <small className="truncate text-micro leading-[1.2] text-ink-muted">{subtitle}</small>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** The menu itself: it scrolls where the window is too short for it, so the person and Sign out stay in sight. */
export function SidebarMenu({ children }: { children: ReactNode }) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <div
      className={cn(
        '-mx-3 -my-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-1 short:gap-0.5',
        collapsed && 'items-center',
      )}
    >
      {children}
    </div>
  );
}

interface SidebarUserProps {
  name: string;
  roleName: string;
  seed: string;
}

/** Signed-in person at the bottom of the sidebar (bundle.css `usercard`). */
export function SidebarUser({ name, roleName, seed }: SidebarUserProps) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <div
      data-slot="sidebar-user"
      className="mt-2 flex flex-none items-center gap-2.5 border-t border-border p-3 squat:mt-0 squat:py-1.5"
    >
      <Avatar name={name} seed={seed} />
      {collapsed ? null : (
        <div className="grid min-w-0 leading-[1.3]">
          <b className="truncate text-body-sm leading-[1.3]">{name}</b>
          <small className="truncate text-caption leading-[1.3] font-normal text-ink-muted">
            {roleName}
          </small>
        </div>
      )}
    </div>
  );
}

export function NavLabel({ children }: { children: ReactNode }) {
  const { collapsed } = useContext(SidebarContext);
  if (collapsed) return null;
  return (
    <div className="px-3 pt-4 pb-1.5 short:pt-3 short:pb-1 text-caption font-semibold text-ink-muted">
      {children}
    </div>
  );
}

interface NavItemProps {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  count?: number;
  /** Mirror the icon in RTL (sign-out arrow). */
  iconDirectional?: boolean;
  /** Render the child element (a router Link) with nav-item styles. */
  asChild?: boolean;
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
}

function navItemClassName(active: boolean, collapsed: boolean, className?: string): string {
  return cn(
    'relative flex h-10 min-h-8 shrink short:h-9 coarse:h-11 coarse:shrink-0 w-full cursor-pointer items-center gap-3 rounded-md border-0 bg-transparent px-3 text-start text-ui font-medium text-ink-muted no-underline',
    'hover:bg-muted hover:text-ink',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    active &&
      'bg-primary-soft font-semibold text-primary-soft-fg hover:bg-primary-soft hover:text-primary-soft-fg',
    collapsed && 'w-12 justify-center p-0',
    className,
  );
}

export function NavItem({
  icon,
  label,
  active = false,
  count,
  iconDirectional = false,
  asChild = false,
  children,
  className,
  onClick,
}: NavItemProps) {
  const { collapsed } = useContext(SidebarContext);
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      type={asChild ? undefined : 'button'}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={navItemClassName(active, collapsed, className)}
    >
      {asChild ? (
        children
      ) : (
        <NavItemContent
          icon={icon}
          iconDirectional={iconDirectional}
          label={label}
          count={count}
          collapsed={collapsed}
        />
      )}
    </Component>
  );
}

interface NavItemContentProps {
  icon: LucideIcon;
  iconDirectional?: boolean;
  label: string;
  count?: number;
  collapsed: boolean;
}

export function NavItemContent({
  icon,
  iconDirectional,
  label,
  count,
  collapsed,
}: NavItemContentProps) {
  return (
    <>
      {collapsed && count ? (
        <IconWithCount icon={icon} count={count} />
      ) : (
        <Icon icon={icon} directional={iconDirectional} />
      )}
      {collapsed ? null : <span>{label}</span>}
      {count && !collapsed ? <NavCount value={count} /> : null}
    </>
  );
}

/** The count at the end of a full-width row; on the collapsed rail it sits on the icon instead. */
function NavCount({ value }: { value: number }) {
  return (
    <b className="ms-auto grid h-5.5 min-w-5.5 place-items-center rounded-full bg-primary px-1.5 text-caption leading-none font-bold text-primary-fg tabular">
      {formatCount(value)}
    </b>
  );
}
