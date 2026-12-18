// The next few holidays in the company calendar, so planners see the days off that leave counts skip.
import { CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useUpcomingHolidays } from '@/features/holidays/api/holidays-api';
import { formatIsoDate, weekdayName } from '@/lib/calendar-format';

function HolidayLines({ query }: { query: ReturnType<typeof useUpcomingHolidays> }) {
  const { t } = useTranslation(['reports', 'settings']);
  const { locale } = useLocale();
  if (query.isPending) return <Skeleton className="h-32 w-full" />;
  if (query.isError)
    return (
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('retry')}
        onRetry={() => void query.refetch()}
      />
    );
  if (query.data.length === 0)
    return (
      <EmptyState
        icon={CalendarDays}
        title={t('holidaysEmptyTitle')}
        description={t('holidaysEmptyBody')}
      />
    );
  return (
    <ul className="grid gap-3">
      {query.data.map((holiday) => (
        <li key={holiday.id} className="flex items-center justify-between gap-3">
          <span className="grid">
            <span className="text-body-sm font-semibold">{holiday.name[locale]}</span>
            <span className="text-caption text-ink-muted">
              {weekdayName(holiday.date, locale)} · {formatIsoDate(holiday.date, locale)}
            </span>
          </span>
          <Badge tone={holiday.kind === 'official' ? 'info' : 'neutral'}>
            {t(`settings:holidays.kinds.${holiday.kind}`)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function UpcomingHolidaysCard({ className }: { className?: string }) {
  const { t } = useTranslation('reports');
  const query = useUpcomingHolidays();
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-card-title">{t('holidaysTitle')}</CardTitle>
      </CardHeader>
      <CardBody>
        <HolidayLines query={query} />
      </CardBody>
    </Card>
  );
}
