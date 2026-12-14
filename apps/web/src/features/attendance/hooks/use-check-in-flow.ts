// Ties Home's check-in card together: what the button shows and does, the hint under it, the check-out
// confirmation and the toasts. The browser location is only sent; the server decides inside/outside.
import { type CheckInInput, type TodayAttendance, workedMinutes } from '@hrflow/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import type { CheckInButtonState } from '@/components/hr/check-in-button';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { formatDuration } from '@/lib/calendar-format';
import { formatTime } from '@/lib/format';
import { useCheckIn, useCheckOut } from '../api/attendance-api';
import { dayState } from './home-display';
import { useOfficeLocation, type OfficeLocation } from './use-office-location';

const KNOWN_ERRORS = [
  'OUTSIDE_OFFICE_ZONE',
  'LOCATION_INACCURATE',
  'ALREADY_CHECKED_IN',
  'NOT_CHECKED_IN',
  'ALREADY_CHECKED_OUT',
  'FORBIDDEN',
] as const;
type KnownError = (typeof KNOWN_ERRORS)[number];

function knownError(error: Error): KnownError | 'GENERIC' {
  const code = error instanceof ApiRequestError ? error.code : '';
  return (KNOWN_ERRORS as readonly string[]).includes(code) ? (code as KnownError) : 'GENERIC';
}

type HintKey = 'locationDenied' | 'locationUnavailable' | 'moveCloser';

function canCheckIn(today: TodayAttendance, location: OfficeLocation): boolean {
  if (location.state !== 'located') return false;
  return today.office === null || location.inside;
}

function hintKey(today: TodayAttendance, location: OfficeLocation): HintKey | undefined {
  if (location.state === 'denied') return 'locationDenied';
  if (location.state === 'unavailable') return 'locationUnavailable';
  if (location.state === 'located' && today.office && !location.inside) return 'moveCloser';
  return undefined;
}

/** The two mutations with their toasts; the check-in sends the browser fix, never a time. */
function useCheckInActions(today: TodayAttendance) {
  const { t } = useTranslation(['attendance', 'errors']);
  const { locale } = useLocale();
  const checkIn = useCheckIn();
  const checkOut = useCheckOut();
  const time = (instant: string) => formatTime(new Date(instant), locale, today.timeZone);
  const onError = (error: Error) => {
    notify.danger(t(`errors:${knownError(error)}`));
  };
  const onCheckedIn = (next: TodayAttendance) => {
    const at = next.record?.checkInAt;
    notify.success(t('checkedInToast'), at ? t('checkedInDetail', { time: time(at) }) : undefined);
  };
  const onCheckedOut = (next: TodayAttendance) => {
    const record = next.record;
    if (!record?.checkInAt || !record.checkOutAt) return;
    const minutes = workedMinutes(
      new Date(record.checkInAt),
      new Date(record.checkOutAt),
      new Date(),
    );
    const duration = formatDuration(minutes, locale);
    notify.success(
      t('checkedOutToast'),
      t('checkedOutDetail', { time: time(record.checkOutAt), duration }),
    );
  };
  return {
    busy: checkIn.isPending || checkOut.isPending,
    checkIn: (fix: CheckInInput) => {
      checkIn.mutate(fix, { onSuccess: onCheckedIn, onError });
    },
    checkOut: () => {
      checkOut.mutate(undefined, { onSuccess: onCheckedOut, onError });
    },
  };
}

export function useCheckInFlow(today: TodayAttendance, now: Date | undefined) {
  const { t } = useTranslation('attendance');
  const state = dayState(today.record);
  const location = useOfficeLocation(today.office, state !== 'done');
  const actions = useCheckInActions(today);
  const [confirming, setConfirming] = useState(false);
  const checkInAt = today.record?.checkInAt ? new Date(today.record.checkInAt) : null;
  const checkOutAt = today.record?.checkOutAt ? new Date(today.record.checkOutAt) : null;
  const worked = checkInAt
    ? workedMinutes(checkInAt, checkOutAt, now ?? new Date(today.serverTime))
    : 0;
  const onClick = () => {
    if (state !== 'out') setConfirming(true);
    else if (location.state === 'located') actions.checkIn(location.fix);
  };
  const confirmCheckOut = () => {
    setConfirming(false);
    actions.checkOut();
  };
  return {
    state,
    location,
    worked,
    checkInAt,
    checkOutAt,
    hint: state === 'out' ? hintKey(today, location) : undefined,
    button: { ...buttonFor(state, canCheckIn(today, location), t), busy: actions.busy, onClick },
    confirm: { open: confirming, setOpen: setConfirming, onConfirm: confirmCheckOut },
  };
}

function buttonFor(
  state: ReturnType<typeof dayState>,
  allowed: boolean,
  t: (key: 'checkIn' | 'checkOut' | 'doneForToday') => string,
): { state: CheckInButtonState; label: string } {
  if (state === 'done') return { state: 'done', label: t('doneForToday') };
  if (state === 'in') return { state: 'out', label: t('checkOut') };
  return { state: allowed ? 'in' : 'off', label: t('checkIn') };
}
