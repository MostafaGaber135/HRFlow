// Confirmation modal from bundle.css `modal` on Radix AlertDialog: question title, consequence, cancel + one confirm.
// Escape or a click on the scrim cancels. Use variant="destructive" only for destructive confirmations.
import type { LucideIcon } from 'lucide-react';
import { AlertDialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { Icon } from './icon';
import { useReturnFocus } from './return-focus';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: LucideIcon;
  iconDirectional?: boolean;
  title: string;
  description: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  confirmVariant?: 'default' | 'destructive';
  onConfirm: () => void;
  /** Render inside this element instead of <body> (design-system previews). */
  container?: HTMLElement | null;
  /** Position inside the container instead of the viewport. */
  contained?: boolean;
  /** Keep focus where it is on open (static previews); real dialogs move focus to Cancel. */
  preventAutoFocus?: boolean;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const returnFocus = useReturnFocus();
  const position = props.contained ? 'absolute' : 'fixed';
  return (
    <AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialog.Portal container={props.container}>
        <AlertDialog.Overlay
          className={cn(position, 'inset-0 z-60 bg-overlay')}
          onClick={() => {
            props.onOpenChange(false);
          }}
        />
        <div
          className={cn(
            position,
            'pointer-events-none inset-0 z-60 grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center p-4',
          )}
        >
          <AlertDialog.Content
            onOpenAutoFocus={(event) => {
              returnFocus.onOpenAutoFocus(event);
              if (props.preventAutoFocus) event.preventDefault();
            }}
            onCloseAutoFocus={returnFocus.onCloseAutoFocus}
            className="pointer-events-auto flex max-h-full w-modal max-w-full flex-col rounded-xl border border-border bg-surface text-ink shadow-lg"
          >
            <ConfirmDialogBody {...props} />
          </AlertDialog.Content>
        </div>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

function ConfirmDialogBody(props: ConfirmDialogProps) {
  return (
    <>
      <div className="min-h-0 overflow-y-auto">
        <div className="flex items-start gap-3 px-5 pt-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-fg">
            <Icon icon={props.icon} directional={props.iconDirectional} />
          </span>
          <AlertDialog.Title className="m-0 text-title-md">{props.title}</AlertDialog.Title>
        </div>
        <AlertDialog.Description className="px-5 pt-2 pb-5 ps-18 text-ui text-ink-muted">
          {props.description}
        </AlertDialog.Description>
      </div>
      <div className="flex flex-none flex-wrap justify-end gap-2 rounded-b-xl border-t border-border bg-muted px-5 py-3.5 squat:py-2">
        <AlertDialog.Cancel asChild>
          <Button variant="outline">{props.cancelLabel}</Button>
        </AlertDialog.Cancel>
        <AlertDialog.Action asChild>
          <Button variant={props.confirmVariant ?? 'default'} onClick={props.onConfirm}>
            {props.confirmLabel}
          </Button>
        </AlertDialog.Action>
      </div>
    </>
  );
}
