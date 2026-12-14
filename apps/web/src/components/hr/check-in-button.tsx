// The large round check-in button (design `.ci-btn`): primary to check in, danger to check out, a soft check
// when the day is done, and a dashed disabled circle when you are outside the office zone.
import { Check, LogIn, LogOut, type LucideIcon } from 'lucide-react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';

export type CheckInButtonState = 'in' | 'out' | 'off' | 'done';

const STYLE: Record<
  CheckInButtonState,
  { icon: LucideIcon; directional: boolean; className: string }
> = {
  in: {
    icon: LogIn,
    directional: true,
    className:
      'bg-primary text-primary-fg shadow-[0_0_0_10px_var(--primary-soft),var(--shadow-md)] hover:bg-primary-hover',
  },
  out: {
    icon: LogOut,
    directional: true,
    className: 'bg-danger text-danger-fg shadow-[0_0_0_10px_var(--danger-soft),var(--shadow-md)]',
  },
  off: {
    icon: LogIn,
    directional: true,
    className:
      'cursor-not-allowed border-2 border-dashed border-border-strong bg-muted text-ink-muted',
  },
  done: {
    icon: Check,
    directional: false,
    className: 'cursor-default bg-success-soft text-success-soft-fg',
  },
};

interface CheckInButtonProps {
  state: CheckInButtonState;
  label: string;
  onClick?: () => void;
  busy?: boolean;
}

export function CheckInButton({ state, label, onClick, busy = false }: CheckInButtonProps) {
  const style = STYLE[state];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === 'off' || state === 'done' || busy}
      aria-busy={busy || undefined}
      className={cn(
        'flex size-44 flex-col items-center justify-center gap-2 rounded-full border-0 text-[16px] font-bold',
        'focus-visible:outline-3 focus-visible:outline-offset-6 focus-visible:outline-ring max-phone:size-38',
        style.className,
      )}
    >
      <Icon icon={style.icon} size="hero" directional={style.directional} />
      <span>{label}</span>
    </button>
  );
}
