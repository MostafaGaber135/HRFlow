// A day's attendance status as a badge (design "AS" map): present, late, absent, on leave, not checked in;
// weekends and holidays get a plain neutral badge. `label` overrides the words (home says "لم تسجل بعد").
import type { DayStatus } from '@hrflow/shared';
import { Check, Clock, Send, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, type BadgeTone } from '@/components/ui/badge';

const STYLE: Record<DayStatus, { tone: BadgeTone; icon?: LucideIcon }> = {
  present: { tone: 'success', icon: Check },
  late: { tone: 'warning', icon: Clock },
  absent: { tone: 'danger', icon: X },
  leave: { tone: 'info', icon: Send },
  none: { tone: 'neutral', icon: Clock },
  weekend: { tone: 'neutral' },
  holiday: { tone: 'neutral' },
  untracked: { tone: 'neutral' },
};

/** What else is true of the day, beside its status: worked on a day off, left early. */
export function AttendanceFlags({
  record,
}: {
  record: { workedOnDayOff: boolean; leftEarly: boolean };
}) {
  const { t } = useTranslation('attendance');
  return (
    <>
      {record.workedOnDayOff ? <Badge tone="info">{t('status.workedOnDayOff')}</Badge> : null}
      {record.leftEarly ? <Badge tone="warning">{t('leftEarly')}</Badge> : null}
    </>
  );
}

/** A dash for a day before attendance started: it is not a status anybody has to explain. */
function UntrackedDay() {
  const { t } = useTranslation('attendance');
  return (
    <span title={t('status.untracked')}>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{t('status.untracked')}</span>
    </span>
  );
}

export function AttendanceBadge({ status, label }: { status: DayStatus; label?: string }) {
  const { t } = useTranslation('attendance');
  if (status === 'untracked') return <UntrackedDay />;
  const style = STYLE[status];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {label ?? t(`status.${status}`)}
    </Badge>
  );
}
