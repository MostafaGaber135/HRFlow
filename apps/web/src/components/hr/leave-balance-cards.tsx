// The three balance cards on Home: annual (indigo), casual (amber) and sick (teal). Annual and casual show days
// left and a bar of days used; sick leave has no yearly balance, so its card shows the days taken this year.
// On phones the cards shrink to a compact row without icons or the "used" line.
import type { LeaveBalanceSummary, LeaveTypeKey } from '@hrflow/shared';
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
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/progress';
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
    <div className="text-[30px] leading-9.5 font-bold tabular-nums max-phone:text-[22px] max-phone:leading-7">
      {days}
      <small className="ms-1.5 text-body leading-[inherit] font-medium text-ink-muted max-phone:hidden">
        {t('daysUnit', { count: days })}
      </small>
    </div>
  );
}

function BalanceCard({ balance }: { balance: LeaveBalanceSummary }) {
  const { t } = useTranslation('attendance');
  const tone = TONE[balance.type];
  const type = t(`leaveType.${balance.type}`);
  return (
    <Card className="grid content-start gap-2.5 px-5 py-4.5 max-phone:gap-1.5 max-phone:p-3">
      <div className="flex items-center gap-3">
        <span
          className={cn('grid size-8 place-items-center rounded-[10px] max-phone:hidden', tone.box)}
        >
          <Icon icon={LEAVE_TYPE_ICON[balance.type]} />
        </span>
        <span className="text-body-sm font-semibold text-ink-muted max-phone:text-[11px] max-phone:leading-4">
          {balance.totalDays === null ? type : t('balance', { type, context: balance.type })}
        </span>
      </div>
      <BalanceFigure days={balance.remainingDays ?? balance.usedDays} />
      {balance.totalDays === null ? (
        <div className="text-caption text-ink-muted max-phone:hidden">{t('takenThisYear')}</div>
      ) : (
        <>
          <Progress tone={tone.bar} value={balance.usedDays} max={balance.totalDays} label={type} />
          <div className="text-caption text-ink-muted max-phone:hidden">
            {t('used', { used: balance.usedDays, total: balance.totalDays })}
          </div>
        </>
      )}
    </Card>
  );
}

export function LeaveBalanceCards({ balances }: { balances: readonly LeaveBalanceSummary[] }) {
  return (
    <div className="grid grid-cols-3 gap-5 max-phone:gap-2">
      {balances.map((balance) => (
        <BalanceCard key={balance.type} balance={balance} />
      ))}
    </div>
  );
}
