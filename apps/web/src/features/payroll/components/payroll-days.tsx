// The days that count in a month's pay: the date, why, and what happens with it. Read only; the owner's choices are
// drawn into each row by the draft (run-days.tsx).
import {
  daysText,
  PAYROLL_DAY_LABELS,
  type PayrollDay,
  type PayrollDayOutcome,
} from '@hrflow/shared';
import { Check, CircleHelp, Minus, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { formatIsoDate, weekdayName } from '@/lib/calendar-format';

const OUTCOME: Record<PayrollDayOutcome, { tone: BadgeTone; icon: LucideIcon }> = {
  deducted: { tone: 'danger', icon: Minus },
  waived: { tone: 'success', icon: Check },
  kept: { tone: 'success', icon: Check },
  undecided: { tone: 'warning', icon: CircleHelp },
};
const WHOLE_DAY = 100;

/** Hundredths of a day as "3 days" or "2.5 days". */
export function useDaysText() {
  const { t } = useTranslation('payroll');
  return (hundredths: number) =>
    t('days', { count: hundredths / WHOLE_DAY, value: daysText(hundredths) });
}

export function useDayReason() {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  return (day: PayrollDay) => {
    const reason = PAYROLL_DAY_LABELS[locale][day.reason];
    return day.minutesLate > 0
      ? `${reason} · ${t('minutesLate', { count: day.minutesLate })}`
      : reason;
  };
}

interface DayRowProps {
  day: PayrollDay;
  /** Under the reason: the owner's own reason, for example. */
  note?: ReactNode;
  actions?: ReactNode;
  /** The employee's own page: the decision is not theirs, so it says "waiting for a decision". */
  own?: boolean;
}

export function DayRow({ day, note, actions, own = false }: DayRowProps) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const reasonOf = useDayReason();
  const { tone, icon } = OUTCOME[day.outcome];
  const partial = day.outcome === 'deducted' && day.percent > 0 && day.percent < WHOLE_DAY;
  const outcome = own && day.outcome === 'undecided' ? 'undecidedOwn' : day.outcome;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
      <span className="grid min-w-0 gap-0.5 text-body-sm">
        <span>
          <b>{formatIsoDate(day.date, locale)}</b>
          <span className="text-ink-muted"> · {weekdayName(day.date, locale)}</span>
        </span>
        <span className="text-ink-muted">
          {reasonOf(day)}
          {day.request ? (
            <>
              {' · '}
              <bdi>{day.request.code}</bdi>
            </>
          ) : null}
        </span>
        {note}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <Badge tone={tone} icon={icon}>
          {partial ? t('outcome.partial', { percent: day.percent }) : t(`outcome.${outcome}`)}
        </Badge>
        {actions}
      </span>
    </li>
  );
}

export function PayrollDays({ days, own }: { days: readonly PayrollDay[]; own?: boolean }) {
  return (
    <ul className="m-0 list-none divide-y divide-border p-0">
      {days.map((day) => (
        <DayRow key={`${day.date}-${day.reason}`} day={day} own={own} />
      ))}
    </ul>
  );
}
