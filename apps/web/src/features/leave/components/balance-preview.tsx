// Sticky "Balance preview" card: current days, the days asked for and what would remain after approval, plus
// who the request goes to. Leave without a balance shows only its days and the rule it follows.
import type { BalanceImpact, LeaveFormOptions, LeaveTypeKey } from '@hrflow/shared';
import { Calendar, CalendarClock, Info, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount } from '@/components/hr/day-count';
import { EmptyState } from '@/components/hr/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Note } from '@/components/ui/note';
import { Progress } from '@/components/ui/progress';
import { formatDateRange, formatDays, formatIsoDate } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import {
  annualStartFor,
  balanceFor,
  casualUsedFor,
  countsCalendarDays,
  periodDays,
  periodImpact,
  type LimitedBalance,
  type PickedPeriod,
} from '../hooks/leave-period';
import { useApproverName } from '../hooks/use-approver';
import { BalanceChange, CasualNote, ImpactLines } from './balance-change';

interface BalanceRowsProps {
  balance: LimitedBalance;
  days: number;
}

interface DeductionProps {
  type: LeaveTypeKey;
  period: PickedPeriod;
  options: LeaveFormOptions;
  days: number;
}

/** "Annual leave 21 → 19"; casual leave also shows the annual balance it is taken from (Art. 128). */
function Deduction({ type, period, options, days }: DeductionProps) {
  const { t } = useTranslation('leave');
  const annual = balanceFor('annual', period, options);
  if (!annual) return null;
  const annualLine = (
    <BalanceChange
      label={t('change.annual')}
      before={annual.remainingDays}
      after={annual.remainingDays - days}
    />
  );
  if (type !== 'casual')
    return <div className="mb-2 border-b border-border pb-2">{annualLine}</div>;
  const used = casualUsedFor(period, options);
  return (
    <div className="mb-2 border-b border-border pb-2">
      <BalanceChange
        label={t('change.casualThisYear')}
        before={used}
        after={used + days}
        of={options.policy.casual.maxDaysPerYear}
      />
      {annualLine}
      <CasualNote />
    </div>
  );
}

function UnlimitedPreview({ type, days }: { type: LeaveTypeKey; days: number }) {
  const { t } = useTranslation('leave');
  return (
    <>
      <div className="text-display-md tabular-nums">
        {days}
        <small className="ms-1.5 text-body leading-[inherit] font-medium text-ink-muted">
          {t(countsCalendarDays(type) ? 'calendarDaysUnit' : 'workingDaysUnit', { count: days })}
        </small>
      </div>
      <p className="m-0 mt-3.5 text-body-sm text-ink-muted">{t(`noBalance.${type}`)}</p>
    </>
  );
}

function BalanceSums({ balance, days }: BalanceRowsProps) {
  const { t } = useTranslation('leave');
  const after = balance.remainingDays - days;
  const tint = after < 0 && 'text-danger';
  return (
    <>
      <div className="flex justify-between py-1.5">
        <span>{t('currentBalance')}</span>
        <b>
          <DayCount days={balance.remainingDays} />
        </b>
      </div>
      <div className="flex justify-between py-1.5">
        <span>{t('requested')}</span>
        <b dir="ltr" className={cn(tint)}>
          − {days}
        </b>
      </div>
      <div className="mt-1.5 flex justify-between border-t border-border pt-3 pb-1.5 text-[15px]">
        <span>{t('remainingAfter')}</span>
        <b dir="ltr" className={cn('text-[24px] leading-7.5', tint)}>
          {after}
        </b>
      </div>
    </>
  );
}

function OverBalance() {
  const { t } = useTranslation('leave');
  return (
    <Note tone="danger" icon={TriangleAlert} className="mt-3">
      {t('overBalance')}
    </Note>
  );
}

function BalanceRows({ balance, days }: BalanceRowsProps) {
  const { t } = useTranslation('leave');
  const used = balance.usedDays + days;
  const over = days > balance.remainingDays;
  const usedText = t('usedAfter', { used, total: balance.totalDays });
  return (
    <>
      <BalanceSums balance={balance} days={days} />
      <Progress
        className="mt-3"
        tone={over ? 'danger' : 'success'}
        value={used}
        max={balance.totalDays}
        label={usedText}
      />
      <div className="mt-1.5 text-caption font-normal text-ink-muted">{usedText}</div>
      {over ? <OverBalance /> : null}
    </>
  );
}

/** A period that touches two leave years: what each one gives, and what is left of it. */
function SplitPreview({ impact, days }: { impact: BalanceImpact[]; days: number }) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  return (
    <>
      <div className="flex justify-between py-1.5">
        <span>{t('requested')}</span>
        <b>{formatDays(days, locale)}</b>
      </div>
      <p className="m-0 mb-1 text-body-sm text-ink-muted">{t('splitYears')}</p>
      <ImpactLines impact={impact} />
      {impact.some(({ after }) => after < 0) ? <OverBalance /> : null}
    </>
  );
}

function Approver({ approver }: Pick<LeaveFormOptions, 'approver'>) {
  const { t } = useTranslation('leave');
  const name = useApproverName()(approver);
  if (approver.kind === 'automatic')
    return (
      <CardBody className="border-t border-border pt-4">
        <Note tone="info" icon={Info}>
          {t('autoApprove')}
        </Note>
      </CardBody>
    );
  return (
    <CardBody className="flex items-center gap-3 border-t border-border pt-4">
      <Avatar name={name} seed={approver.person?.id} />
      <div>
        <div className="text-caption font-normal text-ink-muted">{t('goesTo')}</div>
        <b>{name}</b>
        {approver.kind === 'manager' ? (
          <span className="text-caption font-normal text-ink-muted"> · {t('lineManager')}</span>
        ) : null}
      </div>
    </CardBody>
  );
}

interface BalancePreviewProps {
  type: LeaveTypeKey;
  period: PickedPeriod;
  options: LeaveFormOptions;
}

function PreviewBody({ type, period, options }: BalancePreviewProps) {
  const { t } = useTranslation('leave');
  const balance = balanceFor(type, period, options);
  const days = periodDays(type, period, options);
  const { locale } = useLocale();
  if (!period.from)
    return (
      <EmptyState
        icon={Calendar}
        title={t('previewEmptyTitle')}
        description={t('previewEmptyBody')}
        className="px-3 py-7"
      />
    );
  const start = annualStartFor(type, period, options);
  if (start)
    return (
      <EmptyState
        icon={CalendarClock}
        title={t('startsOn', { date: formatIsoDate(start, locale) })}
        description={t('startsOnBody')}
        className="px-3 py-7"
      />
    );
  const impact = periodImpact(type, period, options);
  if (impact.length > 1) return <SplitPreview impact={impact} days={days} />;
  return balance ? (
    <>
      {type === 'annual' || type === 'casual' ? (
        <Deduction type={type} period={period} options={options} days={days} />
      ) : null}
      <BalanceRows balance={balance} days={days} />
    </>
  ) : (
    <UnlimitedPreview type={type} days={days} />
  );
}

export function BalancePreview(props: BalancePreviewProps) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const { from, to } = props.period;
  return (
    <Card className="sticky top-0 max-wide:static">
      <CardHeader>
        <CardTitle className="text-card-title">{t('previewTitle')}</CardTitle>
        {from ? (
          <Badge tone="info" plain>
            {formatDateRange(from, to, locale)}
          </Badge>
        ) : null}
      </CardHeader>
      <CardBody aria-live="polite">
        <PreviewBody {...props} />
      </CardBody>
      <Approver approver={props.options.approver} />
    </Card>
  );
}
