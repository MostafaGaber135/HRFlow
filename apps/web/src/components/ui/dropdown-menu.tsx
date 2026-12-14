// Row-action menu from the prototype's `menu` on Radix DropdownMenu (keyboard, typeahead, focus return).
// <DropdownMenu trigger={<IconButton …/>} items={[{ label, icon, onSelect, tone: 'danger' }]} />.
import type { LucideIcon } from 'lucide-react';
import { DropdownMenu as RadixMenu } from 'radix-ui';
import type { ReactElement } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export interface MenuItem {
  key: string;
  label: string;
  icon?: LucideIcon;
  tone?: 'default' | 'danger';
  onSelect: () => void;
}

interface DropdownMenuProps {
  trigger: ReactElement;
  items: readonly MenuItem[];
  align?: 'start' | 'end';
}

export function DropdownMenu({ trigger, items, align = 'end' }: DropdownMenuProps) {
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger asChild>{trigger}</RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          align={align}
          sideOffset={4}
          className="z-50 grid w-menu gap-0.5 rounded-lg border border-border bg-surface p-1.5 shadow-md"
        >
          {items.map((item) => (
            <RadixMenu.Item
              key={item.key}
              onSelect={item.onSelect}
              className={cn(
                'flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-start text-body-sm font-medium text-ink outline-none',
                'data-highlighted:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                item.tone === 'danger' && 'text-danger-soft-fg',
              )}
            >
              {item.icon ? <Icon icon={item.icon} /> : null}
              {item.label}
            </RadixMenu.Item>
          ))}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
