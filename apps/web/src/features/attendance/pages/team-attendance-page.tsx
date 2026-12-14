// Screen 09 (and its loading, empty and error states 10–12), Team attendance (att.team): one day of your team
// with search and filters. With att.edit the card covers the whole company and the department filter opens.
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { useTeamAttendance } from '../api/attendance-api';
import { TeamFiltersBar } from '../components/team-filters';
import { TeamEmpty, TeamError, TeamSkeleton, TeamTable } from '../components/team-table';
import { useTeamFilters } from '../hooks/use-team-filters';

function PageHeader() {
  const { t } = useTranslation('team');
  return (
    <div className="mb-5 max-phone:mb-3.5">
      <h1 className="m-0 text-title-lg max-phone:text-title-phone">{t('title')}</h1>
      <p className="m-0 mt-0.5 text-body-sm text-ink-muted">{t('subtitle')}</p>
    </div>
  );
}

export function TeamAttendancePage() {
  const { t } = useTranslation('team');
  const { filters, applied, update, reset } = useTeamFilters();
  const team = useTeamAttendance(applied);
  const company = team.data?.scope === 'company';
  return (
    <>
      <PageHeader />
      <Card className="overflow-hidden">
        <CardHeader>
          {/* 36px line box: the prototype's header row is as tall as its 36px state switcher, a demo-only control. */}
          <CardTitle className="text-card-title leading-9">
            {company ? t('companyCardTitle') : t('title')}
          </CardTitle>
        </CardHeader>
        <TeamFiltersBar filters={filters} data={team.data} onChange={update} onReset={reset} />
        {team.isPending ? (
          <TeamSkeleton />
        ) : team.isError ? (
          <TeamError onRetry={() => void team.refetch()} />
        ) : team.data.items.length === 0 ? (
          <TeamEmpty onClear={reset} />
        ) : (
          <TeamTable data={team.data} />
        )}
      </Card>
    </>
  );
}
