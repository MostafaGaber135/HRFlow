// Floating panel (prototype `notifp`) on Radix Popover, aligned to the inline end; the notifications panel uses it.
// <Popover trigger={<IconButton …/>} label="Notifications" anchorClassName="fixed end-4 top-17">{(close) => …}</Popover>.
import { Popover as RadixPopover } from 'radix-ui';
import { useState, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface PopoverProps {
  trigger: ReactElement;
  label: string;
  /** Where the panel's top inline-end corner sits. */
  anchorClassName: string;
  children: (close: () => void) => ReactNode;
  className?: string;
}

export function Popover({ trigger, label, anchorClassName, children, className }: PopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <RadixPopover.Root open={open} onOpenChange={setOpen}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Anchor aria-hidden="true" className={anchorClassName} />
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="end"
          avoidCollisions={false}
          aria-label={label}
          className={cn(
            'z-50 flex max-h-[min(520px,calc(100dvh-90px))] w-95 max-w-[calc(100vw-32px)] flex-col rounded-xl border border-border bg-surface shadow-lg outline-none',
            className,
          )}
        >
          {children(() => {
            setOpen(false);
          })}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
