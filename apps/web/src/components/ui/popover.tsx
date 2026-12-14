// Floating panel (prototype `notifp`) on Radix Popover; the notifications panel builds on it.
// <Popover trigger={<IconButton …/>} label="Notifications">…</Popover>; aligns to the inline end.
import { Popover as RadixPopover } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface PopoverProps {
  trigger: ReactElement;
  label: string;
  children: ReactNode;
  className?: string;
}

export function Popover({ trigger, label, children, className }: PopoverProps) {
  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="end"
          sideOffset={8}
          aria-label={label}
          className={cn(
            'z-50 flex max-h-130 w-95 max-w-[calc(100vw-32px)] flex-col rounded-xl border border-border bg-surface shadow-lg',
            className,
          )}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
