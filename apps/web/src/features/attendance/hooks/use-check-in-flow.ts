// Ties Home's check-in card together: what the button shows and does, the hint under it, the
// confirmations (a day off, an early check-out) and the toasts. The browser location is only sent; the server decides inside/outside.
import { type TodayAttendance, workedMinutes } from '@hrflow/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import type { CheckInButtonState } from '@/components/hr/check-in-button';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { formatDuration } from '@/lib/calendar-format';
import { formatTime } from '@/lib/format';
import { useCheckIn, useCheckOut } from '../api/attendance-api';
import { dayState, isBeforeWorkEnd } from './home-display';
import { useOfficeLocation, type LocationFix, type OfficeLocation } from './use-office-location';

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

/** What the person is asked to confirm before the request is sent. */
export type AttendanceQuestion = 'dayOff' | 'checkOut' | 'earlyCheckOut';

function useAttendanceToasts(today: TodayAttendance) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  const time = (instant: string) => formatTime(new Date(instant), locale, today.timeZone);
  return {
    checkedIn: ({ record, office }: TodayAttendance) => {
      const at = record?.checkInAt;
      // Without an office on the map there is no zone to be inside of.
      const detail = (at: string) => (office ? t('checkedInDetail', { time: time(at) }) : time(at));
      notify.success(t('checkedInToast'), at ? detail(at) : undefined);
    },
    checkedOut: ({ record }: TodayAttendance) => {
      if (!record?.checkInAt || !record.checkOutAt) return;
      const [from, to] = [new Date(record.checkInAt), new Date(record.checkOutAt)];
      const duration = formatDuration(workedMinutes(from, to, to), locale);
      notify.success(
        t('checkedOutToast'),
        t('checkedOutDetail', { time: time(record.checkOutAt), duration }),
      );
    },
  };
}

/** The two mutations; the check-in sends the browser fix, never a time. When the server wants a confirmation the
 *  screen did not know about (the calendar or the hours changed), it is asked for instead of an error. */
function useCheckInActions(today: TodayAttendance, ask: (question: AttendanceQuestion) => void) {
  const { t } = useTranslation('errors');
  const toasts = useAttendanceToasts(today);
  const checkIn = useCheckIn();
  const checkOut = useCheckOut();
  const onError = (error: Error) => {
    const code = error instanceof ApiRequestError ? error.code : undefined;
    if (code === 'DAY_OFF_CONFIRMATION') ask('dayOff');
    else if (code === 'EARLY_CHECKOUT_CONFIRMATION') ask('earlyCheckOut');
    else notify.danger(t(knownError(error)));
  };
  return {
    busy: checkIn.isPending || checkOut.isPending,
    checkIn: (fix: LocationFix, confirmDayOff: boolean) => {
      checkIn.mutate({ ...fix, confirmDayOff }, { onSuccess: toasts.checkedIn, onError });
    },
    checkOut: (confirmEarly: boolean) => {
      checkOut.mutate({ confirmEarly }, { onSuccess: toasts.checkedOut, onError });
    },
  };
}

/** The button's click and the dialog in front of it. */
function useConfirmedAttendance(today: TodayAttendance, location: OfficeLocation, now: Date) {
  const [question, setQuestion] = useState<AttendanceQuestion>();
  const actions = useCheckInActions(today, setQuestion);
  const checkIn = (confirmDayOff: boolean) => {
    if (location.state === 'located') actions.checkIn(location.fix, confirmDayOff);
  };
  const onClick = () => {
    if (dayState(today.record) !== 'out')
      setQuestion(isBeforeWorkEnd(today, now) ? 'earlyCheckOut' : 'checkOut');
    else if (today.dayOff) setQuestion('dayOff');
    else checkIn(false);
  };
  const onConfirm = () => {
    setQuestion(undefined);
    if (question === 'dayOff') checkIn(true);
    else actions.checkOut(question === 'earlyCheckOut');
  };
  const close = () => {
    setQuestion(undefined);
  };
  return { busy: actions.busy, onClick, confirm: { question, close, onConfirm } };
}

export function useCheckInFlow(today: TodayAttendance, now: Date | undefined) {
  const { t } = useTranslation('attendance');
  const state = dayState(today.record);
  const location = useOfficeLocation(today.office, state !== 'done');
  const instant = now ?? new Date(today.serverTime);
  const { busy, onClick, confirm } = useConfirmedAttendance(today, location, instant);
  const checkInAt = today.record?.checkInAt ? new Date(today.record.checkInAt) : null;
  const checkOutAt = today.record?.checkOutAt ? new Date(today.record.checkOutAt) : null;
  const worked = checkInAt ? workedMinutes(checkInAt, checkOutAt, instant) : 0;
  return {
    state,
    location,
    worked,
    checkInAt,
    checkOutAt,
    hint: state === 'out' ? hintKey(today, location) : undefined,
    button: { ...buttonFor(state, canCheckIn(today, location), t), busy, onClick },
    confirm,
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
