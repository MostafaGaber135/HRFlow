// One day of your team with search and filters, and its loading, empty and error states (screens 09-12); shown on
// Team attendance and on the dashboard. With att.edit it covers the whole company and opens the department filter.
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { useTeamAttendance } from '../api/attendance-api';
import { useTeamFilters } from '../hooks/use-team-filters';
import { TeamFiltersBar } from './team-filters';
import { TeamEmpty, TeamError, TeamNoReports, TeamSkeleton, TeamTable } from './team-table';

export function TeamCard() {
  const { t } = useTranslation('team');
  const { filters, applied, update, reset } = useTeamFilters();
  const team = useTeamAttendance(applied);
  const company = team.data?.scope === 'company';
  return (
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
      ) : team.data.people === 0 ? (
        <TeamNoReports />
      ) : team.data.items.length === 0 ? (
        <TeamEmpty onClear={reset} />
      ) : (
        <TeamTable data={team.data} />
      )}
    </Card>
  );
}
