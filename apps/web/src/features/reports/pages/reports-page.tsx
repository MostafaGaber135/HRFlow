// Screen 14, Reports (rp.view), of the company or of the viewer's direct reports: four headline figures, the daily attendance trend and late arrivals by department,
// as charts or tables, for the chosen period and department; then the department summary, leave balances and the upcoming holidays.
// A section shows only to those the API serves it to (REPORT_ACCESS in packages/shared).
import { DEFAULT_REPORT_RANGE, type AttendanceReport } from '@hrflow/shared';
import { ChartNoAxesColumn, Check, Clock, Users, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { KpiCard, KpiGrid, KpiGridSkeleton } from '@/components/hr/kpi-card';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCanOpenReport } from '@/features/authorization/can';
import { ALL_DEPARTMENTS, useAttendanceReport, type ReportFilters } from '../api/reports-api';
import { DepartmentSummaryCard } from '../components/department-summary-card';
import { ExportButtons } from '../components/export-buttons';
import { LeaveBalancesCard } from '../components/leave-balances-card';
import { LateBars } from '../components/late-bars';
import { ReportFiltersCard, type ReportView } from '../components/report-filters';
import { LateTable, TrendTable } from '../components/report-tables';
import { TrendChart } from '../components/trend-chart';
import { UpcomingHolidaysCard } from '@/features/holidays/components/upcoming-holidays-card';

const NO_VALUE = '—';
const percent = (rate: number | null) => (rate === null ? NO_VALUE : `${String(rate)}%`);

function Headlines({ report }: { report: AttendanceReport }) {
  const { t } = useTranslation('reports');
  const hours = report.averageDailyHours?.toFixed(1) ?? NO_VALUE;
  return (
    <KpiGrid>
      <KpiCard
        tone="success"
        icon={Check}
        label={t('averageRate')}
        value={percent(report.attendanceRate)}
      />
      <KpiCard tone="warning" icon={Clock} label={t('lateArrivals')} value={report.lateArrivals} />
      <KpiCard
        tone="danger"
        icon={X}
        label={t('absenceRate')}
        value={percent(report.absenceRate)}
      />
      <KpiCard tone="info" icon={Clock} label={t('averageHours')} value={hours} />
    </KpiGrid>
  );
}

interface ReportCardProps {
  title: string;
  note?: string;
  className: string;
  children: ReactNode;
}

function ReportCard({ title, note, className, children }: ReportCardProps) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-card-title">{title}</CardTitle>
        {note ? <span className="text-caption font-normal text-ink-muted">{note}</span> : null}
      </CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

/** Says why there is nothing: the viewer sees only direct reports, and has none. */
function NoReports() {
  const { t } = useTranslation('reports');
  return (
    <Card>
      <EmptyState icon={Users} title={t('noReportsTitle')} description={t('noReportsBody')} />
    </Card>
  );
}

function ReportDetails({ report, view }: { report: AttendanceReport; view: ReportView }) {
  const { t } = useTranslation('reports');
  const { trend, lateByDepartment: late } = report;
  if (trend.length === 0)
    return (
      <Card>
        <EmptyState icon={ChartNoAxesColumn} title={t('emptyTitle')} description={t('emptyBody')} />
      </Card>
    );
  return (
    <div className="grid grid-cols-12 items-start gap-5 max-phone:gap-3.5">
      <ReportCard
        title={t('trendTitle')}
        note={t('workingDaysOnly')}
        className="col-span-8 max-wide:col-span-12"
      >
        {view === 'chart' ? <TrendChart trend={trend} /> : <TrendTable trend={trend} />}
      </ReportCard>
      <ReportCard title={t('lateTitle')} className="col-span-4 max-wide:col-span-12">
        {view === 'chart' ? <LateBars rows={late} /> : <LateTable rows={late} />}
      </ReportCard>
    </div>
  );
}

function ReportSections({ report, view }: { report: AttendanceReport; view: ReportView }) {
  const { t } = useTranslation('reports');
  return (
    <>
      <Headlines report={report} />
      {report.daysOffWorked > 0 ? (
        <p className="m-0 text-body-sm text-ink-muted">
          {t('daysOffWorked', { count: report.daysOffWorked })}
        </p>
      ) : null}
      <ReportDetails report={report} view={view} />
      {report.departmentSummary.length > 0 ? (
        <DepartmentSummaryCard rows={report.departmentSummary} />
      ) : null}
    </>
  );
}

function ReportBody({
  query,
  view,
}: {
  query: ReturnType<typeof useAttendanceReport>;
  view: ReportView;
}) {
  const { t } = useTranslation('reports');
  if (query.isPending)
    return (
      <>
        <KpiGridSkeleton />
        <Skeleton className="h-94 w-full rounded-lg" />
      </>
    );
  if (query.isError)
    return (
      <Card>
        <LoadError
          title={t('errorTitle')}
          body={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => void query.refetch()}
        />
      </Card>
    );
  if (query.data.people === 0) return <NoReports />;
  return <ReportSections report={query.data} view={view} />;
}

export function ReportsPage() {
  const { t } = useTranslation('reports');
  const [view, setView] = useState<ReportView>('chart');
  const [filters, setFilters] = useState<ReportFilters>({
    range: DEFAULT_REPORT_RANGE,
    departmentId: ALL_DEPARTMENTS,
  });
  const report = useAttendanceReport(filters);
  const showsBalances = useCanOpenReport('leaveBalances');
  const canExport = useCanOpenReport('attendanceExport') && report.data?.people !== 0;
  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t(report.data?.scope === 'team' ? 'teamSubtitle' : 'subtitle')}
        action={canExport ? <ExportButtons filters={filters} period={report.data} /> : undefined}
      />
      <div className="grid content-start gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
        <ReportFiltersCard
          filters={filters}
          departments={report.data?.departments ?? []}
          view={view}
          onChange={(change) => {
            setFilters((current) => ({ ...current, ...change }));
          }}
          onViewChange={setView}
        />
        <ReportBody query={report} view={view} />
        {showsBalances ? <LeaveBalancesCard /> : null}
        <UpcomingHolidaysCard />
      </div>
    </>
  );
}
