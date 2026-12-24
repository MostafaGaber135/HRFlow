// Text button from the prototype's `linkbtn`: 13px, bold, primary colour, underlined on hover.
// <LinkButton onClick={markAllRead}>Mark all read</LinkButton>.
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function LinkButton({ className, type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className={cn(
        'tap inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-ui-sm font-semibold text-primary enabled:hover:underline',
        'focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
