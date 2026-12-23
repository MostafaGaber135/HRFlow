// Screens 07 and 15, Dashboard (att.team): today's head counts, then the approvals waiting for this reviewer, the
// next holidays and the attendance table. What it covers (own team or whole company) comes from the server, not from the role.
import type { AttendanceSummary } from '@hrflow/shared';
import { Check, Clock, Send, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { KpiCard, KpiGrid, KpiGridSkeleton } from '@/components/hr/kpi-card';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card } from '@/components/ui/card';
import { useAttendanceSummary } from '@/features/attendance/api/attendance-api';
import { TeamCard } from '@/features/attendance/components/team-card';
import { useSessionStore } from '@/features/auth/session-store';
import { canAny } from '@/features/authorization/can';
import { UpcomingHolidaysCard } from '@/features/holidays/components/upcoming-holidays-card';
import { ApprovalsCard } from '@/features/leave/components/approvals-card';
import { permissionsForPath } from '@/features/shell/navigation';
import { formatIsoDate, weekdayName } from '@/lib/calendar-format';

const KPIS = [
  { status: 'present', icon: Check, tone: 'success' },
  { status: 'absent', icon: X, tone: 'danger' },
  { status: 'late', icon: Clock, tone: 'warning' },
  { status: 'leave', icon: Send, tone: 'info' },
] as const;

function DashboardHeader({ summary }: { summary: AttendanceSummary | undefined }) {
  const { t } = useTranslation('dashboard');
  const { locale } = useLocale();
  if (!summary) return <PageHeader title={t('title')} subtitle={'\u00a0'} />;
  const company = summary.scope === 'company';
  const scope = company ? t('allDepartments') : summary.department?.name[locale];
  const day = t('day', {
    weekday: weekdayName(summary.date, locale),
    date: formatIsoDate(summary.date, locale),
  });
  return (
    <PageHeader
      title={company ? t('companyTitle') : t('teamTitle')}
      subtitle={scope ? `${day} · ${scope}` : day}
    />
  );
}

function HeadCounts({ query }: { query: ReturnType<typeof useAttendanceSummary> }) {
  const { t } = useTranslation(['dashboard', 'attendance', 'team']);
  if (query.isPending) return <KpiGridSkeleton />;
  if (query.isError)
    return (
      <Card>
        <LoadError
          title={t('team:errorTitle')}
          body={t('team:errorBody')}
          retryLabel={t('team:retry')}
          onRetry={() => void query.refetch()}
        />
      </Card>
    );
  const { counts, total } = query.data;
  return (
    <KpiGrid>
      {KPIS.map(({ status, icon, tone }) => (
        <KpiCard
          key={status}
          tone={tone}
          icon={icon}
          label={t(`attendance:status.${status}`)}
          value={counts[status]}
          caption={t('todayOfEmployees', { count: total })}
        />
      ))}
    </KpiGrid>
  );
}

export function DashboardPage() {
  const summary = useAttendanceSummary();
  const canReview = useSessionStore((state) =>
    canAny(state.session?.user.permissions, permissionsForPath('/approvals')),
  );
  return (
    <>
      <DashboardHeader summary={summary.data} />
      <div className="grid content-start gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
        <HeadCounts query={summary} />
        {canReview ? <ApprovalsCard /> : null}
        <UpcomingHolidaysCard wide />
        <TeamCard />
      </div>
    </>
  );
}
