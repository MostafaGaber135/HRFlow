// Writes a notification's sentence and its age in the reader's language from the stored key and values.
import {
  DEFAULT_TIME_ZONE,
  isoDateInTimeZone,
  type LeaveTypeKey,
  type NotificationItem,
} from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { formatDays, formatMonthYear } from '@/lib/calendar-format';
import { formatClockTime, type Locale } from '@/lib/format';

const MILLISECONDS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_DAY = 86_400_000;

export type Age =
  { unit: 'now' | 'yesterday' } | { unit: 'minutes' | 'hours' | 'days'; count: number };

/** Minutes and hours within a calendar day of the company, then "yesterday" and whole days. */
export function ageOf(at: Date, now: Date, timeZone = DEFAULT_TIME_ZONE): Age {
  const minutes = Math.floor((now.getTime() - at.getTime()) / MILLISECONDS_PER_MINUTE);
  if (minutes < 1) return { unit: 'now' };
  if (minutes < MINUTES_PER_HOUR) return { unit: 'minutes', count: minutes };
  const dayOf = (instant: Date) => Date.parse(isoDateInTimeZone(instant, timeZone));
  const days = Math.round((dayOf(now) - dayOf(at)) / MILLISECONDS_PER_DAY);
  if (days === 0) return { unit: 'hours', count: Math.floor(minutes / MINUTES_PER_HOUR) };
  return days === 1 ? { unit: 'yesterday' } : { unit: 'days', count: days };
}

/** The design writes the morning deadline as plain "09:15" in Arabic and "9:15 AM" in English. */
function deadlineText(deadline: string, locale: Locale): string {
  return deadline && locale === 'en' ? formatClockTime(deadline, locale) : deadline;
}

const FALLBACK_LEAVE_TYPE: LeaveTypeKey = 'annual';

export function useNotificationText() {
  const { t } = useTranslation(['notifications', 'attendance']);
  const { locale } = useLocale();
  const textOf = ({ messageKey, params, actorName }: NotificationItem): string => {
    const type = params.leaveType ?? FALLBACK_LEAVE_TYPE;
    return t(`text.${messageKey}`, {
      name: actorName?.[locale] ?? t('someone'),
      code: params.requestCode ?? '',
      type: t(`attendance:leaveType.${type}`),
      leave: t(`leave.${type}`),
      theLeave: t(`theLeave.${type}`),
      time: params.time ? formatClockTime(params.time, locale) : '',
      deadline: deadlineText(params.deadline ?? '', locale),
      count: params.count ?? 0,
      days: formatDays(params.days ?? 0, locale),
      month: params.month ? formatMonthYear(params.month, locale) : '',
      rate: params.rate ?? 0,
    });
  };
  const ageText = (at: string, now: Date): string => {
    const age = ageOf(new Date(at), now);
    return 'count' in age ? t(`age.${age.unit}`, { count: age.count }) : t(`age.${age.unit}`);
  };
  return { textOf, ageText };
}
