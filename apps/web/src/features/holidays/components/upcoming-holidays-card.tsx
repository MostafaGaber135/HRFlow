// The next few holidays in the company calendar, so planners see the days off that leave counts skip.
import type { Holiday } from '@hrflow/shared';
import { CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/authorization/can';
import { formatIsoDate, weekdayName } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import { useUpcomingHolidays } from '../api/holidays-api';

function HolidayLine({ holiday }: { holiday: Holiday }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="grid">
        <span className="text-body-sm font-semibold">{holiday.name[locale]}</span>
        <span className="text-caption text-ink-muted">
          {weekdayName(holiday.date, locale)} · {formatIsoDate(holiday.date, locale)}
        </span>
      </span>
      <Badge tone={holiday.kind === 'official' ? 'info' : 'neutral'}>
        {t(`holidays.kinds.${holiday.kind}`)}
      </Badge>
    </li>
  );
}

interface HolidayLinesProps {
  query: ReturnType<typeof useUpcomingHolidays>;
  /** Side by side, for a card as wide as the page. */
  wide: boolean;
}

function HolidayLines({ query, wide }: HolidayLinesProps) {
  const { t } = useTranslation('reports');
  const canAdd = useCan('co.set');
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
        description={t(canAdd ? 'holidaysEmptyBody' : 'holidaysEmptyRead')}
      />
    );
  return (
    <ul
      className={cn(
        'm-0 grid list-none gap-3 p-0',
        wide && 'grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-8',
      )}
    >
      {query.data.map((holiday) => (
        <HolidayLine key={holiday.id} holiday={holiday} />
      ))}
    </ul>
  );
}

export function UpcomingHolidaysCard({
  className,
  wide = false,
}: {
  className?: string;
  wide?: boolean;
}) {
  const { t } = useTranslation('reports');
  const query = useUpcomingHolidays();
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-card-title">{t('holidaysTitle')}</CardTitle>
      </CardHeader>
      <CardBody>
        <HolidayLines query={query} wide={wide} />
      </CardBody>
    </Card>
  );
}
