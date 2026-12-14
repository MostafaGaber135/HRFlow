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
        'relative m-0 size-4.5 shrink-0 cursor-pointer rounded-sm border-[1.5px] border-border-strong bg-surface',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        'disabled:cursor-not-allowed disabled:opacity-55',
        focusRing,
        className,
      )}
      {...props}
    >
      {/* The check is a rotated corner, drawn in physical coordinates as in bundle.css (it is not directional). */}
      <RadixCheckbox.Indicator
        dir="ltr"
        className="absolute top-0.375 left-1.25 h-2.5 w-1.25 rotate-45 border-r-2 border-b-2 border-primary-fg"
      />
    </RadixCheckbox.Root>
  );
}

export function Switch({ className, ...props }: ComponentProps<typeof RadixSwitch.Root>) {
  return (
    <RadixSwitch.Root
      className={cn(
        'relative m-0 h-5.5 w-10 shrink-0 cursor-pointer rounded-full bg-border-strong transition-colors duration-150',
        'data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-55',
        focusRing,
        className,
      )}
      {...props}
    >
      <RadixSwitch.Thumb
        className={cn(
          'absolute start-0.5 top-0.5 block size-4.5 rounded-full bg-switch-thumb shadow-sm',
          'transition-[inset-inline-start] duration-150 data-[state=checked]:start-5',
        )}
      />
    </RadixSwitch.Root>
  );
}
