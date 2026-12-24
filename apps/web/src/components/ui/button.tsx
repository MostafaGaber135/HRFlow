// Button from bundle.css `btn`: one primary per view, verbs as labels, 2px focus ring with 2px offset.
// <Button variant="outline" size="sm">Cancel</Button>; use asChild to render a link with button looks.
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const buttonVariants = cva(
  [
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap no-underline',
    // On the narrowest phones a long label takes two lines instead of leaving the screen.
    'max-[26rem]:max-w-full max-[26rem]:whitespace-normal max-[26rem]:text-center max-[26rem]:leading-tight',
    'rounded-md border border-transparent font-semibold leading-none',
    'transition-[background-color,border-color,filter] duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:filter-none',
    '[&_svg]:size-4.5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-fg hover:bg-primary-hover',
        outline: 'border-border-strong bg-surface text-ink hover:bg-muted',
        ghost: 'bg-transparent text-ink-muted hover:bg-muted hover:text-ink',
        success: 'bg-success text-success-fg hover:brightness-92',
        destructive: 'bg-danger text-danger-fg hover:brightness-92',
        'destructive-soft': 'bg-danger-soft text-danger-soft-fg hover:brightness-96',
      },
      size: {
        sm: 'h-8 coarse:min-h-11 px-3 text-body-sm leading-none',
        md: 'h-10 coarse:min-h-11 px-4 text-ui leading-none',
        lg: 'h-12 px-6 text-title-sm leading-none',
      },
      iconOnly: { true: 'px-0', false: '' },
    },
    compoundVariants: [
      { size: 'sm', iconOnly: true, className: 'w-8 coarse:min-w-11' },
      { size: 'md', iconOnly: true, className: 'w-10 coarse:min-w-11' },
      { size: 'lg', iconOnly: true, className: 'w-12' },
    ],
    defaultVariants: { variant: 'default', size: 'md', iconOnly: false },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({
  className,
  variant,
  size,
  iconOnly,
  asChild = false,
  type = 'button',
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, iconOnly }), className)}
      {...props}
    />
  );
}
