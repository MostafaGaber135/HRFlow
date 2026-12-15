// Screen 08, Approvals (lv.team): requests waiting for this reviewer, earliest leave first, decided in place.
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { usePendingApprovals } from '../api/leave-api';
import { ApprovalsTable } from '../components/approvals-table';

function ApprovalsBody({ query }: { query: ReturnType<typeof usePendingApprovals> }) {
  const { t } = useTranslation('leave');
  if (query.isPending) return <ApprovalsTable />;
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
    return <EmptyState icon={Check} title={t('caughtUpTitle')} description={t('caughtUpBody')} />;
  return <ApprovalsTable requests={query.data.items} />;
}

export function ApprovalsPage() {
  const { t } = useTranslation('leave');
  const query = usePendingApprovals();
  const count = query.data?.total ?? 0;
  return (
    <>
      <PageHeader title={t('approvalsTitle')} subtitle={t('approvalsSubtitle')} />
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <CardTitle className="text-card-title">{t('pendingApprovals')}</CardTitle>
            {count > 0 ? (
              <Badge tone="warning" plain>
                {count}
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <ApprovalsBody query={query} />
      </Card>
    </>
  );
}
