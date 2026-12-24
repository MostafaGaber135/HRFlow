// A small "i" button that opens a short explanation next to it, e.g. the article a figure is based on. Opens on
// click, Enter or Space (also on phones, where there is no hover) and closes on Escape or a click outside.
// <InfoTip label="Legal basis">Law 14/2025, Art. 124</InfoTip>.
import { Info } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import type { ReactNode } from 'react';
import { Icon } from './icon';

export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger
        aria-label={label}
        className="tap inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-ink-muted hover:bg-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      >
        <Icon icon={Info} className="size-4" />
      </RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          side="top"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-w-[min(18rem,calc(100vw-24px))] rounded-md border border-border bg-surface px-3 py-2 text-body-sm text-ink shadow-lg"
        >
          {children}
          <RadixPopover.Arrow className="fill-surface" />
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
