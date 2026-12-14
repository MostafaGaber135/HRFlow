// Placeholder brand mark from the design: a primary rounded square holding a check (no logo file exists yet).
// Replace this one component when a real mark is supplied.
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-8.5 shrink-0 place-items-center rounded-md bg-primary text-primary-fg',
        className,
      )}
    >
      <Icon icon={Check} />
    </span>
  );
}
