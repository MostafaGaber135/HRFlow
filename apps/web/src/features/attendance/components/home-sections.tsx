// Home's two attendance cards wired to the check-in flow: the clock/check-in card and the "Today" card,
// plus the dialog that confirms a check-out or a check-in on a day off.
import type { TodayAttendance } from '@hrflow/shared';
import { CalendarOff, LogOut } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { AttendanceBadge, AttendanceFlags } from '@/components/hr/attendance-badge';
import { CheckInCard } from '@/components/hr/check-in-card';
import { TodayCard } from '@/components/hr/today-card';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatDuration } from '@/lib/calendar-format';
import { formatTime } from '@/lib/format';
import { clockFace, formatClockTime } from '../hooks/home-display';
import { useCheckInFlow } from '../hooks/use-check-in-flow';
import { LocationBadge } from './location-badge';

const NO_VALUE = '—';

type Flow = ReturnType<typeof useCheckInFlow>;

function DayBadge({ flow, today }: { flow: Flow; today: TodayAttendance }) {
  const { t } = useTranslation('attendance');
  const { record } = today;
  if (flow.state === 'out' || !record)
    return <AttendanceBadge status="none" label={t('notCheckedIn')} />;
  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5">
      {flow.state === 'done' ? (
        <Badge icon={LogOut}>{t('checkedOut')}</Badge>
      ) : (
        <AttendanceBadge status={record.status} />
      )}
      <AttendanceFlags record={record} />
    </span>
  );
}

/** Asks before checking in on a day off, before leaving early, and before the day's only check-out. */
function AttendanceDialog({ flow, today }: { flow: Flow; today: TodayAttendance }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  const { question, close, onConfirm } = flow.confirm;
  const dayOff = question === 'dayOff';
  const early = question === 'earlyCheckOut';
  const values = {
    duration: formatDuration(flow.worked, locale),
    end: formatClockTime(today.workEnd, locale),
  };
  return (
    <ConfirmDialog
      open={question !== undefined}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      icon={dayOff ? CalendarOff : LogOut}
      iconDirectional={!dayOff}
      title={t(dayOff ? 'dayOffTitle' : early ? 'earlyCheckoutTitle' : 'checkoutTitle')}
      description={
        dayOff ? (
          t('dayOffBody')
        ) : (
          <Trans
            t={t}
            i18nKey={early ? 'earlyCheckoutBody' : 'checkoutBody'}
            values={values}
            components={{ b: <b className="text-ink" /> }}
          />
        )
      }
      cancelLabel={t('cancel')}
      confirmLabel={t(dayOff ? 'confirmDayOff' : 'confirmCheckout')}
      confirmVariant={dayOff ? 'default' : 'destructive'}
      onConfirm={onConfirm}
    />
  );
}

export function AttendanceCards({ today, now }: { today: TodayAttendance; now: Date | undefined }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  const flow = useCheckInFlow(today, now);
  const time = (instant: Date | null) =>
    instant ? formatTime(instant, locale, today.timeZone) : NO_VALUE;
  const hours = t('workingHours', {
    start: formatClockTime(today.workStart, locale),
    end: formatClockTime(today.workEnd, locale),
  });
  return (
    <>
      <div className="col-span-7 max-wide:col-span-12">
        <CheckInCard
          clock={now ? clockFace(now, today.timeZone, locale) : undefined}
          workingHours={hours}
          locationBadge={
            <LocationBadge location={flow.location} officeSet={today.office !== null} />
          }
          button={flow.button}
          hint={flow.hint ? t(flow.hint) : undefined}
        />
      </div>
      <div className="col-span-5 max-wide:col-span-12">
        <TodayCard
          badge={<DayBadge flow={flow} today={today} />}
          checkIn={time(flow.checkInAt)}
          checkOut={time(flow.checkOutAt)}
          worked={formatDuration(flow.worked, locale)}
          workedMinutes={flow.worked}
          targetMinutes={today.dailyTargetMinutes}
          minutesLate={flow.state === 'out' ? 0 : (today.record?.minutesLate ?? 0)}
        />
      </div>
      <AttendanceDialog flow={flow} today={today} />
    </>
  );
}
