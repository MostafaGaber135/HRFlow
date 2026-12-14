// Card surfaces from bundle.css `card`, `card-h`, `card-b`: 12px radius, hairline border, shadow-sm.
// <Card><CardHeader><CardTitle>…</CardTitle></CardHeader><CardBody>…</CardBody></Card>.
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-lg border border-border bg-surface shadow-sm', className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 border-b border-border px-5 py-4 max-phone:px-4 max-phone:py-3.5',
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 className={cn('m-0 text-title-md text-ink', className)} {...props} />;
}

export function CardBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-5 max-phone:p-4', className)} {...props} />;
}
