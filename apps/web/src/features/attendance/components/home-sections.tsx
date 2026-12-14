// Home's two attendance cards wired to the check-in flow: the clock/check-in card and the "Today" card,
// plus the check-out confirmation dialog.
import type { TodayAttendance } from '@hrflow/shared';
import { LogOut } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { AttendanceBadge } from '@/components/hr/attendance-badge';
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

function DayBadge({
  flow,
  today,
}: {
  flow: ReturnType<typeof useCheckInFlow>;
  today: TodayAttendance;
}) {
  const { t } = useTranslation('attendance');
  if (flow.state === 'done') return <Badge icon={LogOut}>{t('checkedOut')}</Badge>;
  if (flow.state === 'in' && today.record) return <AttendanceBadge status={today.record.status} />;
  return <AttendanceBadge status="none" label={t('notCheckedIn')} />;
}

function CheckoutDialog({ flow }: { flow: ReturnType<typeof useCheckInFlow> }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  return (
    <ConfirmDialog
      open={flow.confirm.open}
      onOpenChange={flow.confirm.setOpen}
      icon={LogOut}
      iconDirectional
      title={t('checkoutTitle')}
      description={
        <Trans
          t={t}
          i18nKey="checkoutBody"
          values={{ duration: formatDuration(flow.worked, locale) }}
          components={{ b: <b className="text-ink" /> }}
        />
      }
      cancelLabel={t('cancel')}
      confirmLabel={t('confirmCheckout')}
      confirmVariant="destructive"
      onConfirm={flow.confirm.onConfirm}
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
      <CheckoutDialog flow={flow} />
    </>
  );
}
