// Side drawer (shadcn "Sheet", side end) from the prototype's `drawer`: opens from the inline end with a 24px slide.
// Used for longer forms such as add/edit employee; Escape, the scrim and the close button dismiss it.
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { useReturnFocus } from './return-focus';

interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  container?: HTMLElement | null;
  contained?: boolean;
}

function DrawerHeader({ title, closeLabel }: { title: string; closeLabel: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border px-5 py-4 squat:py-1.5">
      <Dialog.Title className="m-0 text-title-md">{title}</Dialog.Title>
      <Dialog.Close asChild>
        <IconButton label={closeLabel}>
          <Icon icon={X} />
        </IconButton>
      </Dialog.Close>
    </div>
  );
}

export function Drawer({
  open,
  onOpenChange,
  title,
  closeLabel,
  children,
  footer,
  container,
  contained,
}: DrawerProps) {
  const returnFocus = useReturnFocus();
  const position = contained ? 'absolute' : 'fixed';
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className={cn(position, 'inset-0 z-55 bg-overlay')} />
        <Dialog.Content
          {...returnFocus}
          aria-describedby={undefined}
          className={cn(
            position,
            'safe-top inset-y-0 end-0 z-60 flex w-drawer max-w-full flex-col border-s border-border bg-surface shadow-lg',
            'pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] rtl:pr-0 rtl:pl-[env(safe-area-inset-left,0px)]',
            'animate-drawer-in rtl:animate-drawer-in-rtl',
          )}
        >
          <DrawerHeader title={title} closeLabel={closeLabel} />
          <div className="flex-1 content-start overflow-auto p-5">{children}</div>
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-muted px-5 py-3.5 squat:py-2">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
