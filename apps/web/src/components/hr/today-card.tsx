// Home's "Today" card: status badge, check-in and check-out times, hours worked against the daily target,
// and a warning note with the minutes late.
import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/progress';

interface TodayCardProps {
  badge: ReactNode;
  checkIn: string;
  checkOut: string;
  worked: string;
  workedMinutes: number;
  targetMinutes: number;
  minutesLate: number;
}

const MINUTES_PER_HOUR = 60;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-body-sm text-ink-muted">{label}</dt>
      <dd className="m-0 text-end font-semibold">{value}</dd>
    </div>
  );
}

export function TodayCard(props: TodayCardProps) {
  const { t } = useTranslation('attendance');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('todayTitle')}</CardTitle>
        {props.badge}
      </CardHeader>
      <CardBody>
        <dl className="m-0 grid gap-3">
          <Row label={t('checkInTime')} value={props.checkIn} />
          <Row label={t('checkOutTime')} value={props.checkOut} />
          <Row label={t('hoursWorked')} value={props.worked} />
        </dl>
        <Progress
          className="mt-4 mb-1.5"
          tone="success"
          value={props.workedMinutes}
          max={props.targetMinutes}
          label={t('hoursWorked')}
        />
        <div className="text-caption text-ink-muted">
          {t('dailyTarget', { hours: props.targetMinutes / MINUTES_PER_HOUR })}
        </div>
        {props.minutesLate > 0 ? (
          <div className="mt-3 flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-body-sm text-warning-soft-fg">
            <Icon icon={TriangleAlert} size="sm" className="mt-px" />
            <span>{t('lateNote', { minutes: props.minutesLate })}</span>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
