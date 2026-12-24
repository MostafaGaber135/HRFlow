// Checkbox and Switch from bundle.css `cb` and `switch`, built on Radix for keyboard and screen-reader support.
// <Checkbox checked onCheckedChange={...} />; <Switch checked onCheckedChange={...} aria-label="..." />.
import { Checkbox as RadixCheckbox, Switch as RadixSwitch } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

export function Checkbox({ className, ...props }: ComponentProps<typeof RadixCheckbox.Root>) {
  return (
    <RadixCheckbox.Root
      className={cn(
        'tap m-0 inline-flex size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-sm border-[1.5px] border-border-strong bg-surface p-0',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        'aria-invalid:border-danger',
        'disabled:cursor-not-allowed disabled:opacity-55',
        focusRing,
        className,
      )}
      {...props}
    >
      <RadixCheckbox.Indicator className="flex size-full items-center justify-center">
        <CheckMark />
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  );
}

/** The check is a rotated corner as in bundle.css `.cb:checked::after`: 5x10 content plus 2px strokes (7x12),
 * centred in the box. It is not directional, so it looks the same in RTL and LTR. */
function CheckMark() {
  return (
    <span
      aria-hidden="true"
      className="block h-3 w-1.75 shrink-0 rotate-45 border-r-2 border-b-2 border-primary-fg"
    />
  );
}

export function Switch({ className, ...props }: ComponentProps<typeof RadixSwitch.Root>) {
  return (
    <RadixSwitch.Root
      className={cn(
        'tap relative m-0 h-5.5 w-10 shrink-0 cursor-pointer rounded-full bg-border-strong transition-colors duration-150',
        'data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-55',
        // In the dark theme a grey track beside a light-indigo one reads alike: off is an outlined, empty track.
        'dark:data-[state=unchecked]:bg-muted dark:data-[state=unchecked]:ring-[1.5px] dark:data-[state=unchecked]:ring-border-strong dark:data-[state=unchecked]:ring-inset',
        focusRing,
        className,
      )}
      {...props}
    >
      <RadixSwitch.Thumb
        className={cn(
          'absolute start-0.5 top-0.5 block size-4.5 rounded-full bg-switch-thumb shadow-sm',
          'transition-[inset-inline-start] duration-150 data-[state=checked]:start-5',
          'dark:data-[state=unchecked]:bg-ink-muted',
        )}
      />
    </RadixSwitch.Root>
  );
}
