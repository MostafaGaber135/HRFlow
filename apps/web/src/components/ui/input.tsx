// Text inputs from bundle.css `input`, `textarea` and `input-icon`: 40px high, border-strong, invalid via aria-invalid.
// Emails, phones and passwords should pass dir="ltr" so they read left to right inside Arabic forms.
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export const controlClassName = cn(
  'w-full rounded-md border border-border-strong bg-surface text-ui text-ink',
  'placeholder:text-ink-muted placeholder:opacity-100',
  'focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-ring',
  'aria-invalid:border-danger',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-muted',
);

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(controlClassName, 'h-10 coarse:h-11 px-3', className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(controlClassName, 'min-h-22 resize-y px-3 py-2.5 leading-ltr', className)}
      {...props}
    />
  );
}

type InputWithIconProps = ComponentProps<'input'> & { icon: LucideIcon };

/** Input with a leading icon at the inline start of the page, also when the text itself reads left to right. */
export function InputWithIcon({ icon, className, ...props }: InputWithIconProps) {
  return (
    <div className="relative">
      <Icon
        icon={icon}
        className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted"
      />
      <Input className={cn('ps-9.5', props.dir === 'ltr' && 'rtl:pr-9.5', className)} {...props} />
    </div>
  );
}
