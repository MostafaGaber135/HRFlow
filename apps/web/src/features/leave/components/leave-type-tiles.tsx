// The four leave-type tiles: icon, name and days left ("No deduction" for leave without a limit). Two columns
// on phones; exactly one is chosen.
import {
  LEAVE_TYPE_KEYS,
  needsDocument,
  type LeaveFormOptions,
  type LeaveTypeKey,
} from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { LEAVE_TYPE_ICON } from '@/components/hr/leave-balance-cards';
import { useLocale } from '@/app/providers/locale-provider';
import { dayCountText } from '@/components/hr/day-count';
import { Icon } from '@/components/ui/icon';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { formatIsoDate } from '@/lib/calendar-format';
import { RequiredMark } from '@/components/ui/required-legend';
import { cn } from '@/lib/cn';
import { annualStartFor, balanceFor, type PickedPeriod } from '../hooks/leave-period';

const TILE_CLASS =
  'grid cursor-pointer content-start justify-items-start gap-0.5 rounded-lg border border-border-strong bg-surface p-3 text-start text-[0.833313rem] leading-[normal] text-ink hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const CHOSEN_CLASS =
  'border-primary bg-primary-soft shadow-[0_0_0_1px_var(--primary)] hover:bg-primary-soft';

interface LeaveTypeTilesProps {
  value: LeaveTypeKey;
  period: PickedPeriod;
  options: LeaveFormOptions;
  onChange: (type: LeaveTypeKey) => void;
}

/** Days left, or the day annual and casual leave start while they cannot be taken yet. */
function TileDays({
  type,
  period,
  options,
}: Omit<LeaveTypeTilesProps, 'value' | 'onChange'> & { type: LeaveTypeKey }) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const balance = balanceFor(type, period, options);
  const start = annualStartFor(type, period, options);
  if (start) return t('startsOn', { date: formatIsoDate(start, locale) });
  if (!balance) return t('noDeduction');
  if (balance.remainingDays < 0)
    return t('balanceNow', { days: dayCountText(balance.remainingDays) });
  return t('daysLeft', { count: balance.remainingDays });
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
  const negative = (balanceFor(type, period, options)?.remainingDays ?? 0) < 0;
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
      <small className={cn('text-[0.75rem]', negative ? 'text-danger' : tint)}>
        <TileDays type={type} period={period} options={options} />
      </small>
    </button>
  );
}

export function LeaveTypeTiles(props: LeaveTypeTilesProps) {
  const { t } = useTranslation('leave');
  const isDemo = useIsDemo();
  // The public demo takes no files, so the types that cannot be sent without one are not offered.
  const types = LEAVE_TYPE_KEYS.filter((type) => !isDemo || !needsDocument(type));
  return (
    <div role="group" aria-label={t('type')} className="grid gap-1.5">
      <span className="flex text-label">
        {t('type')}
        <RequiredMark />
      </span>
      <div className="grid grid-cols-4 gap-3 max-phone:grid-cols-2">
        {types.map((type) => (
          <TypeTile key={type} type={type} {...props} />
        ))}
      </div>
    </div>
  );
}
