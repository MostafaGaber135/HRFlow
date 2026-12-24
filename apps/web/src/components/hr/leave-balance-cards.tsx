// The three balance cards on Home: annual (indigo), casual (amber) and sick (teal). Annual and casual show days
// left and a bar of days used; sick leave has no yearly balance, so its card shows the days taken this year.
// On phones the cards shrink to a compact row without icons or the "used" line.
import {
  usesAnnualBalance,
  type IsoDate,
  type LeaveBalanceSummary,
  type LeaveTypeKey,
} from '@hrflow/shared';
import {
  Baby,
  BookOpen,
  Calendar,
  Heart,
  HeartHandshake,
  Landmark,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount } from '@/components/hr/day-count';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/progress';
import { formatIsoDate } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';

export const LEAVE_TYPE_ICON: Record<LeaveTypeKey, LucideIcon> = {
  annual: Calendar,
  casual: Zap,
  sick: Heart,
  maternity: HeartHandshake,
  childbirth: Baby,
  exam: BookOpen,
  hajj: Landmark,
  unpaid: Wallet,
};

const OTHER_TONE = { box: 'bg-muted text-ink-muted', bar: 'primary' } as const;
const TONE: Record<LeaveTypeKey, { box: string; bar: 'primary' | 'success' | 'warning' }> = {
  annual: { box: 'bg-primary-soft text-primary-soft-fg', bar: 'primary' },
  casual: { box: 'bg-warning-soft text-warning-soft-fg', bar: 'warning' },
  sick: { box: 'bg-success-soft text-success-soft-fg', bar: 'success' },
  maternity: OTHER_TONE,
  childbirth: OTHER_TONE,
  exam: OTHER_TONE,
  hajj: OTHER_TONE,
  unpaid: OTHER_TONE,
};

function BalanceFigure({ days }: { days: number }) {
  const { t } = useTranslation('attendance');
  return (
    <div className="text-[1.875rem] leading-[2.375rem] font-bold tabular-nums max-phone:text-[1.375rem] max-phone:leading-[1.75rem]">
      <DayCount days={days} />
      <small className="ms-1.5 text-body leading-[inherit] font-medium text-ink-muted max-phone:hidden">
        {t('daysUnit', { count: days })}
      </small>
    </div>
  );
}

/** Before six months of service (Art. 124): the day annual and casual leave start, instead of "0 of 0". */
function StartsOn({ date }: { date: IsoDate }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  return (
    <div className="grid gap-1">
      <span className="text-caption text-ink-muted">{t('leaveStartsOn')}</span>
      <b className="text-title-md max-phone:text-body-sm">{formatIsoDate(date, locale)}</b>
    </div>
  );
}

function BalanceDays({ balance, type }: { balance: LeaveBalanceSummary; type: string }) {
  const { t } = useTranslation('attendance');
  return (
    <>
      <BalanceFigure days={balance.remainingDays ?? balance.usedDays} />
      {balance.totalDays === null ? (
        <div className="text-caption text-ink-muted max-phone:hidden">{t('takenThisYear')}</div>
      ) : (
        <>
          <Progress
            tone={TONE[balance.type].bar}
            value={balance.usedDays}
            max={balance.totalDays}
            label={type}
          />
          <div className="text-caption text-ink-muted max-phone:hidden">
            {t('used', { used: balance.usedDays, total: balance.totalDays })}
          </div>
        </>
      )}
    </>
  );
}

function BalanceCard({
  balance,
  startsOn,
}: {
  balance: LeaveBalanceSummary;
  startsOn: IsoDate | null;
}) {
  const { t } = useTranslation('attendance');
  const type = t(`leaveType.${balance.type}`);
  return (
    <Card className="grid content-start gap-2.5 px-5 py-4.5 max-phone:gap-1.5 max-phone:p-3">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'grid size-8 flex-none place-items-center rounded-[10px] max-phone:hidden',
            TONE[balance.type].box,
          )}
        >
          <Icon icon={LEAVE_TYPE_ICON[balance.type]} />
        </span>
        <span className="text-body-sm font-semibold text-ink-muted max-phone:text-[0.6875rem] max-phone:leading-[1rem]">
          {balance.totalDays === null ? type : t('balance', { type, context: balance.type })}
        </span>
      </div>
      {startsOn && usesAnnualBalance(balance.type) ? (
        <StartsOn date={startsOn} />
      ) : (
        <BalanceDays balance={balance} type={type} />
      )}
    </Card>
  );
}

interface LeaveBalanceCardsProps {
  balances: readonly LeaveBalanceSummary[];
  /** The first day annual leave can be taken, while it is still ahead. */
  annualStartsOn: IsoDate | null;
}

export function LeaveBalanceCards({ balances, annualStartsOn }: LeaveBalanceCardsProps) {
  return (
    <div className="grid grid-cols-3 gap-5 max-phone:gap-2">
      {balances.map((balance) => (
        <BalanceCard key={balance.type} balance={balance} startsOn={annualStartsOn} />
      ))}
    </div>
  );
}
