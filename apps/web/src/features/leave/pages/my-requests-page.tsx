// Screen 06, My requests (lv.req): the signed-in person's leave requests filtered by status.
import { Link } from '@tanstack/react-router';
import { Inbox, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useMyRequests, type StatusFilter } from '../api/leave-api';
import { RequestsTable } from '../components/requests-table';

const FILTERS: readonly StatusFilter[] = [
  'all',
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'draft',
];

function RequestsBody({ query }: { query: ReturnType<typeof useMyRequests> }) {
  const { t } = useTranslation('leave');
  if (query.isPending) return <RequestsTable />;
  if (query.isError)
    return (
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('retry')}
        onRetry={() => void query.refetch()}
      />
    );
  if (query.data.items.length === 0)
    return <EmptyState icon={Inbox} title={t('emptyTitle')} description={t('emptyBody')} />;
  return <RequestsTable requests={query.data.items} />;
}

export function MyRequestsPage() {
  const { t } = useTranslation(['leave', 'attendance']);
  const [status, setStatus] = useState<StatusFilter>('all');
  const query = useMyRequests(status);
  const options = FILTERS.map((value) => ({
    value,
    label: value === 'all' ? t('all') : t(`attendance:requestStatus.${value}`),
  }));
  const newRequest = (
    <Button asChild>
      <Link to="/leave/new">
        <Icon icon={Plus} />
        {t('requestLeave')}
      </Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={t('listTitle')} subtitle={t('listSubtitle')} action={newRequest} />
      <Card>
        <CardHeader className="max-phone:flex-wrap">
          <SegmentedControl
            label={t('filterLabel')}
            value={status}
            options={options}
            onValueChange={setStatus}
            className="max-w-full max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:*:flex-auto max-sm:*:justify-center"
          />
          {query.data ? (
            <span className="text-body-sm text-ink-muted" aria-live="polite">
              {t('requestCount', { count: query.data.total })}
            </span>
          ) : null}
        </CardHeader>
        <RequestsBody query={query} />
      </Card>
    </>
  );
}
