// Primary navigation from bundle.css `sidebar` / `nav-item`: 248px at the inline start, 72px collapsed rail.
// Items come from permissions, never role names; the active item gets aria-current="page".
import type { LucideIcon } from 'lucide-react';
import { Slot } from 'radix-ui';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { BrandMark } from './brand-mark';
import { Icon } from './icon';

const SidebarContext = createContext({ collapsed: false });

type SidebarProps = ComponentProps<'aside'> & { collapsed?: boolean };

export function Sidebar({ collapsed = false, className, ...props }: SidebarProps) {
  return (
    <SidebarContext.Provider value={{ collapsed }}>
      <aside
        data-collapsed={collapsed || undefined}
        className={cn(
          'flex w-sidebar shrink-0 flex-col gap-1 border-e border-border bg-surface px-3 py-4 transition-[width] duration-150',
          collapsed && 'w-sidebar-rail items-center',
          className,
        )}
        {...props}
      />
    </SidebarContext.Provider>
  );
}

export function SidebarBrand({ name }: { name: string }) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <div className="flex items-center gap-2.5 px-2 pt-1 pb-3">
      <BrandMark />
      {collapsed ? null : <b className="text-brand">{name}</b>}
    </div>
  );
}

export function NavLabel({ children }: { children: ReactNode }) {
  const { collapsed } = useContext(SidebarContext);
  if (collapsed) return null;
  return <div className="px-3 pt-3 pb-1 text-caption font-semibold text-ink-muted">{children}</div>;
}

interface NavItemProps {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  count?: number;
  /** Render the child element (a router Link) with nav-item styles. */
  asChild?: boolean;
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function NavItem({
  icon,
  label,
  active = false,
  count,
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
      className={cn(
        'relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-md border-0 bg-transparent px-3 text-start text-ui font-medium text-ink-muted no-underline',
        'hover:bg-muted hover:text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        active &&
          'bg-primary-soft font-semibold text-primary-soft-fg hover:bg-primary-soft hover:text-primary-soft-fg',
        collapsed && 'w-12 justify-center p-0',
        className,
      )}
    >
      {asChild ? (
        children
      ) : (
        <NavItemContent icon={icon} label={label} count={count} collapsed={collapsed} />
      )}
    </Component>
  );
}

interface NavItemContentProps {
  icon: LucideIcon;
  label: string;
  count?: number;
  collapsed: boolean;
}

export function NavItemContent({ icon, label, count, collapsed }: NavItemContentProps) {
  return (
    <>
      <Icon icon={icon} />
      {collapsed ? null : <span>{label}</span>}
      {count ? <NavCount value={count} collapsed={collapsed} /> : null}
    </>
  );
}

function NavCount({ value, collapsed }: { value: number; collapsed: boolean }) {
  return (
    <b
      className={cn(
        'ms-auto inline-grid h-5.5 min-w-5.5 place-items-center rounded-full bg-primary px-1.5 text-caption leading-none font-bold text-primary-fg',
        collapsed && 'absolute m-0 h-4 min-w-4 translate-x-3.5 -translate-y-3 text-rail-count',
      )}
    >
      {value}
    </b>
  );
}
