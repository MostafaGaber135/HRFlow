// The activity log (audit.view): who did what in the company, newest first, with filters and pages from the server.
// It says which details changed and never their values. Added later; the design has no such screen, so it is
// built from the lists' parts.
import { ScrollText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card } from '@/components/ui/card';
import { isFiltered, NO_FILTERS, useAuditPage, type AuditFilters } from '../api/audit-api';
import { AuditFiltersBar } from '../components/audit-filters';
import { AuditPager } from '../components/audit-pager';
import { AuditTable } from '../components/audit-table';

interface AuditBodyProps {
  query: ReturnType<typeof useAuditPage>;
  filtered: boolean;
  onPage: (page: number) => void;
}

function AuditBody({ query, filtered, onPage }: AuditBodyProps) {
  const { t } = useTranslation(['audit', 'common']);
  if (query.isPending) return <AuditTable />;
  if (query.isError)
    return (
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('common:retry')}
        onRetry={() => void query.refetch()}
      />
    );
  if (query.data.items.length === 0)
    return (
      <EmptyState
        icon={ScrollText}
        title={t('emptyTitle')}
        description={filtered ? t('emptyFiltered') : t('emptyBody')}
      />
    );
  return (
    <>
      <AuditTable entries={query.data.items} />
      <AuditPager data={query.data} busy={query.isPlaceholderData} onPage={onPage} />
    </>
  );
}

export function AuditPage() {
  const { t } = useTranslation('audit');
  const [filters, setFilters] = useState<AuditFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const query = useAuditPage(filters, page);
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Card>
        <AuditFiltersBar
          filters={filters}
          onChange={(change) => {
            setFilters((current) => ({ ...current, ...change }));
            setPage(1);
          }}
        />
        <AuditBody query={query} filtered={isFiltered(filters)} onPage={setPage} />
      </Card>
    </>
  );
}
