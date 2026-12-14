// Draws a Lucide icon with the design's stroke (1.8, round caps) at one of the fixed sizes.
// <Icon icon={Plus} />; pass `directional` for arrows/chevrons/send so they mirror in RTL.
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

const ICON_STROKE_WIDTH = 1.8;

const SIZE_CLASS = {
  badge: 'size-3.5',
  sm: 'size-4',
  md: 'size-4.5',
  empty: 'size-6.5',
  hero: 'size-9',
} as const;

export type IconSize = keyof typeof SIZE_CLASS;

interface IconProps {
  icon: LucideIcon;
  size?: IconSize;
  directional?: boolean;
  className?: string;
}

export function Icon({
  icon: LucideGlyph,
  size = 'md',
  directional = false,
  className,
}: IconProps) {
  return (
    <LucideGlyph
      aria-hidden="true"
      focusable="false"
      strokeWidth={ICON_STROKE_WIDTH}
      className={cn('shrink-0', SIZE_CLASS[size], directional && 'flip-rtl', className)}
    />
  );
}
