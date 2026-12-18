// The four leave-type tiles: icon, name and days left ("No deduction" for leave without a limit). Two columns
// on phones; exactly one is chosen.
import { LEAVE_TYPE_KEYS, type LeaveFormOptions, type LeaveTypeKey } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { LEAVE_TYPE_ICON } from '@/components/hr/leave-balance-cards';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';
import { balanceFor, type PickedPeriod } from '../hooks/leave-period';

const TILE_CLASS =
  'grid cursor-pointer content-start justify-items-start gap-0.5 rounded-lg border border-border-strong bg-surface p-3 text-start text-[13.333px] leading-[normal] text-ink hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const CHOSEN_CLASS =
  'border-primary bg-primary-soft shadow-[0_0_0_1px_var(--primary)] hover:bg-primary-soft';

interface LeaveTypeTilesProps {
  value: LeaveTypeKey;
  period: PickedPeriod;
  options: LeaveFormOptions;
  onChange: (type: LeaveTypeKey) => void;
}

function TypeTile({
  type,
  value,
  period,
  options,
  onChange,
}: LeaveTypeTilesProps & { type: LeaveTypeKey }) {
  const { t } = useTranslation(['leave', 'attendance']);
  const chosen = type === value;
  const balance = balanceFor(type, period, options);
  const tint = chosen ? 'text-primary-soft-fg' : 'text-ink-muted';
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={() => {
        onChange(type);
      }}
      className={cn(TILE_CLASS, chosen && CHOSEN_CLASS)}
    >
      <Icon icon={LEAVE_TYPE_ICON[type]} className={cn('mb-1', tint)} />
      <b>{t(`attendance:leaveType.${type}`)}</b>
      <small className={cn('text-[12px]', tint)}>
        {balance ? t('daysLeft', { count: balance.remainingDays }) : t('noDeduction')}
      </small>
    </button>
  );
}

export function LeaveTypeTiles(props: LeaveTypeTilesProps) {
  const { t } = useTranslation('leave');
  return (
    <div role="group" aria-label={t('type')} className="grid gap-1.5">
      <span className="text-label">{t('type')}</span>
      <div className="grid grid-cols-4 gap-3 max-phone:grid-cols-2">
        {LEAVE_TYPE_KEYS.map((type) => (
          <TypeTile key={type} type={type} {...props} />
        ))}
      </div>
    </div>
  );
}
