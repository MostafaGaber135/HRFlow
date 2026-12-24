// Borderless square icon button (bundle.css `icon-btn`) for toolbars, row menus and close buttons.
// The `label` prop is required and becomes the aria-label, because the button has no visible text.
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const SIZE_CLASS = { md: 'size-10 coarse:size-11', sm: 'tap size-7' } as const;

type IconButtonProps = Omit<ComponentProps<'button'>, 'aria-label'> & {
  label: string;
  size?: keyof typeof SIZE_CLASS;
};

export function IconButton({
  label,
  size = 'md',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'relative inline-grid shrink-0 cursor-pointer place-items-center rounded-md border border-transparent bg-transparent text-ink-muted',
        'hover:bg-muted hover:text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        SIZE_CLASS[size],
        className,
      )}
      {...props}
    />
  );
}
