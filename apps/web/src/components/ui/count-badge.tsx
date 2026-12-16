// A count on an icon's top corner (waiting approvals, unread notifications): 16px, centred digits, "99+" at most.
// It is anchored by its start edge beside the icon, so two digits grow away from the icon, in LTR and RTL.
// <IconWithCount icon={Bell} count={unread} tone="danger" />.
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

const HIGHEST_SHOWN = 99;
const HIGHEST_SINGLE_DIGIT = 9;

const TONE_CLASS = {
  primary: 'bg-primary text-primary-fg',
  danger: 'bg-danger text-danger-fg',
} as const;

export function formatCount(count: number): string {
  return count > HIGHEST_SHOWN ? `${String(HIGHEST_SHOWN)}+` : String(count);
}

/** More digits start further in, so the badge stays clear of the control beside a 40px button. */
function startClass(count: number): string {
  if (count > HIGHEST_SHOWN) return 'px-0.5 ltr:left-1 rtl:right-1';
  return count > HIGHEST_SINGLE_DIGIT ? 'ltr:left-3 rtl:right-3' : 'ltr:left-3.5 rtl:right-3.5';
}

interface IconWithCountProps {
  icon: LucideIcon;
  count?: number;
  tone?: keyof typeof TONE_CLASS;
}

export function IconWithCount({ icon, count = 0, tone = 'primary' }: IconWithCountProps) {
  return (
    <span className="relative grid shrink-0">
      <Icon icon={icon} />
      {count > 0 ? (
        <i
          aria-hidden="true"
          data-slot="count-badge"
          dir="ltr"
          className={cn(
            'pointer-events-none absolute -top-2 grid h-4 min-w-4 place-items-center rounded-full px-1 text-rail-count leading-none font-bold not-italic tabular ring-2 ring-surface',
            startClass(count),
            TONE_CLASS[tone],
          )}
        >
          {formatCount(count)}
        </i>
      ) : null}
    </span>
  );
}
