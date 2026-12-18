// What the chosen leave type allows, in one sentence under the tiles, with the article it is based on, and the
// Art. 124 notice while annual (and so casual) leave has not started yet: never a silent zero balance.
import {
  LEAVE_CATALOGUE,
  LEGAL_BASELINE,
  annualLeaveFrom,
  completedMonths,
  type IsoDate,
  type LeaveFormOptions,
  type LeaveTypeKey,
} from '@hrflow/shared';
import { CalendarClock, Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Note } from '@/components/ui/note';
import { formatIsoDate } from '@/lib/calendar-format';

/** The numbers each type's sentence needs, from the company policy (never below the law). */
function ruleParams(options: LeaveFormOptions) {
  const { policy } = options;
  return {
    firstYear: policy.annual.firstYearDays,
    days: policy.annual.days,
    minDays: LEGAL_BASELINE.taking.minDaysPerYear.value,
    block: LEGAL_BASELINE.taking.minConsecutiveDays.value,
    perRequest: policy.casual.maxDaysPerRequest,
    perYear: policy.casual.maxDaysPerYear,
    months: policy.maternity.months,
    maternityTimes: policy.maternity.maxTimes,
    childbirthTimes: policy.childbirth.maxTimes,
    notice: policy.exam.noticeDays,
    hajjDays: policy.hajj.calendarDays,
    hajjYears: LEGAL_BASELINE.hajj.minContinuousServiceYears.value,
  };
}

export function TypeRules({ type, options }: { type: LeaveTypeKey; options: LeaveFormOptions }) {
  const { t } = useTranslation('leave');
  const { article } = LEAVE_CATALOGUE[type];
  return (
    <Note tone="info" icon={Scale}>
      <span className="grid gap-0.5">
        <span>{t(`rules.${type}`, ruleParams(options))}</span>
        <small className="text-caption opacity-80">
          {article ? t('rules.basis', { article }) : t('rules.noBasis')}
        </small>
      </span>
    </Note>
  );
}

interface ServiceStartProps {
  today: IsoDate;
  joinedOn: IsoDate;
  /** The first day annual leave can be taken. */
  from: IsoDate;
}

/** Shown while today is before the first day annual (and so casual) leave can be taken. */
export function ServiceStartNote({ today, joinedOn, from }: ServiceStartProps) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  if (from <= today) return null;
  return (
    <Note tone="warning" icon={CalendarClock}>
      <span className="grid gap-0.5">
        <b>{t('serviceStartTitle', { count: completedMonths(joinedOn, from) })}</b>
        <span>{t('serviceStartBody', { date: formatIsoDate(from, locale) })}</span>
      </span>
    </Note>
  );
}

/** The new-request form's notice, worked out from its options. */
export function FormServiceStartNote({ options }: { options: LeaveFormOptions }) {
  const from = annualLeaveFrom(options.joinedOn, options.policy);
  return <ServiceStartNote today={options.today} joinedOn={options.joinedOn} from={from} />;
}
