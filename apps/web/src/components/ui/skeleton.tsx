// Loading placeholder bar from bundle.css `skel`; pulses quietly and stops under prefers-reduced-motion.
// Inside tables pass `onTable` so the bar uses the border color, as the design does.
import { cn } from '@/lib/cn';

interface SkeletonProps {
  className?: string;
  onTable?: boolean;
}

export function Skeleton({ className, onTable = false }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block h-3 max-w-full min-w-0 animate-skeleton rounded-sm',
        onTable ? 'bg-border' : 'bg-muted',
        className,
      )}
    />
  );
}
