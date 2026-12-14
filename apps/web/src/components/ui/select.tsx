// Native <select> styled as bundle.css `select`, with the chevron at the inline end.
// Native keeps the platform picker on phones and full keyboard/screen-reader support; options are plain <option>s.
import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlClassName } from './input';

const CHEVRON_STROKE_WIDTH = 2.4;

/** A disabled select fades to 70% like the browser's own select in the design, chevron included. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <div className="relative has-disabled:opacity-70">
      <select
        className={cn(
          controlClassName,
          'h-10 cursor-pointer appearance-none ps-3 pe-8.5',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={CHEVRON_STROKE_WIDTH}
        className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-border-strong"
      />
    </div>
  );
}
