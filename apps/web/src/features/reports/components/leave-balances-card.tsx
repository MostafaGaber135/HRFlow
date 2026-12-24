// Leave balances report: this leave year's entitlement, days used, days still available and the unused days older
// than the settlement window (Art. 125) for every active employee in scope, with a department filter, a "to settle
// only" switch and an Excel download (rp.export). Figures are based on Law 14/2025 and pending legal review.
import { NO_DEPARTMENT, type LeaveBalanceReport, type LeaveBalanceReportRow } from '@hrflow/shared';
import { ArrowDownToLine, CalendarCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount } from '@/components/hr/day-count';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { ProrationNote } from '@/components/hr/proration-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveTable, TableCell, TableHead, TableRow, TableWrap } from '@/components/ui/table';
import { notify } from '@/components/ui/toast';
import { useCanOpenReport } from '@/features/authorization/can';
import { formatIsoDate } from '@/lib/calendar-format';
import { useErrorText } from '@/lib/use-error-text';
import {
  ALL_DEPARTMENTS,
  useExportLeaveBalances,
  useLeaveBalanceReport,
  type LeaveBalanceFilters,
} from '../api/reports-api';

const COLUMNS = [
  'employee',
  'department',
  'joinedOn',
  'entitlement',
  'used',
  'available',
  'toSettle',
] as const;

interface FilterProps {
  filters: LeaveBalanceFilters;
  departments: LeaveBalanceReport['departments'];
  onChange: (change: Partial<LeaveBalanceFilters>) => void;
}

function DepartmentFilter({ filters, departments, onChange }: FilterProps) {
  const { t } = useTranslation(['reports', 'common']);
  const { locale } = useLocale();
  return (
    <Field label={t('department')} className="w-48 max-phone:w-full">
      {(control) => (
        <Combobox
          {...control}
          searchLabel={t('common:searchDepartments')}
          emptyText={t('common:noMatches')}
          listClassName="min-w-[min(14rem,calc(100vw-16px))]"
          value={filters.departmentId}
          onValueChange={(departmentId) => {
            onChange({ departmentId });
          }}
          options={[
            { value: ALL_DEPARTMENTS, label: t('allDepartments') },
            { value: NO_DEPARTMENT, label: t('noDepartment') },
            ...departments.map((department) => ({
              value: department.id,
              label: department.name[locale],
              keywords: [department.name.ar, department.name.en],
            })),
          ]}
        />
      )}
    </Field>
  );
}

function ExportBalances({
  filters,
  year,
}: {
  filters: LeaveBalanceFilters;
  year: number | undefined;
}) {
  const { t } = useTranslation(['reports', 'errors']);
  const errorText = useErrorText();
  const { locale } = useLocale();
  const exporting = useExportLeaveBalances();
  const download = () => {
    if (year === undefined) return;
    const fileName = `leave-balances-${String(year)}.xlsx`;
    notify.info(t('preparing'), fileName);
    exporting.mutate(
      { filters, locale, fileName },
      {
        onSuccess: () => {
          notify.success(t('fileReady'), fileName);
        },
        onError: (error) => {
          notify.danger(errorText(error));
        },
      },
    );
  };
  return (
    <Button
      variant="outline"
      disabled={year === undefined || exporting.isPending}
      onClick={download}
    >
      <Icon icon={ArrowDownToLine} size="sm" />
      {t('balances.export')}
    </Button>
  );
}

function BalanceFilters({
  filters,
  departments,
  onChange,
  year,
}: FilterProps & { year: number | undefined }) {
  const { t } = useTranslation('reports');
  const canExport = useCanOpenReport('leaveBalancesExport');
  return (
    <div className="flex flex-wrap items-end gap-3 px-5 py-3.5 max-phone:px-4">
      <DepartmentFilter filters={filters} departments={departments} onChange={onChange} />
      <label className="flex h-10 coarse:h-11 items-center gap-2 text-body-sm">
        <Switch
          checked={filters.toSettleOnly}
          onCheckedChange={(toSettleOnly) => {
            onChange({ toSettleOnly });
          }}
        />
        {t('balances.toSettleOnly')}
      </label>
      <div className="grow" />
      {canExport ? <ExportBalances filters={filters} year={year} /> : null}
    </div>
  );
}

function BalanceRow({ row }: { row: LeaveBalanceReportRow }) {
  const { t } = useTranslation('reports');
  const { locale } = useLocale();
  const label = (column: (typeof COLUMNS)[number]) => t(`balances.columns.${column}`);
  return (
    <TableRow>
      <TableCell card="title" label={label('employee')} className="font-semibold">
        {row.employee.name[locale]}
      </TableCell>
      <TableCell label={label('department')}>
        {row.department?.name[locale] ?? t('noDepartment')}
      </TableCell>
      <TableCell label={label('joinedOn')}>{formatIsoDate(row.joinedOn, locale)}</TableCell>
      <TableCell label={label('entitlement')}>
        {row.entitlementDays}
        {row.proration ? <ProrationNote proration={row.proration} /> : null}
      </TableCell>
      <TableCell label={label('used')}>{row.usedDays}</TableCell>
      <TableCell label={label('available')}>
        {row.annualStartsOn ? (
          t('balances.startsOn', { date: formatIsoDate(row.annualStartsOn, locale) })
        ) : (
          <DayCount days={row.availableDays} />
        )}
      </TableCell>
      <TableCell label={label('toSettle')}>
        {row.toSettleDays > 0 ? <Badge tone="warning">{row.toSettleDays}</Badge> : 0}
      </TableCell>
    </TableRow>
  );
}

interface BalanceTableProps {
  report: LeaveBalanceReport;
  filters: LeaveBalanceFilters;
}

/** Says which choice left the table empty, so the person knows what to change. */
function NoBalances({ report, filters }: BalanceTableProps) {
  const { t } = useTranslation('reports');
  const [title, description] = emptyText();
  return <EmptyState icon={CalendarCheck} title={title} description={description} />;

  function emptyText(): [string, string] {
    if (filters.toSettleOnly)
      return [
        t('balances.nothingToSettleTitle'),
        t('balances.nothingToSettleBody', { years: report.settleWithinYears }),
      ];
    if (filters.departmentId !== ALL_DEPARTMENTS)
      return [t('balances.emptyDepartmentTitle'), t('balances.emptyDepartmentBody')];
    if (report.scope === 'team') return [t('noReportsTitle'), t('noReportsBody')];
    return [t('balances.emptyTitle'), t('balances.emptyBody')];
  }
}

function BalanceTable({ report, filters }: BalanceTableProps) {
  const { t } = useTranslation('reports');
  if (report.rows.length === 0) return <NoBalances report={report} filters={filters} />;
  return (
    <TableWrap>
      <ResponsiveTable>
        <thead>
          <TableRow>
            {COLUMNS.map((column) => (
              <TableHead key={column}>{t(`balances.columns.${column}`)}</TableHead>
            ))}
          </TableRow>
        </thead>
        <tbody>
          {report.rows.map((row) => (
            <BalanceRow key={row.employee.id} row={row} />
          ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}

function BalanceSummary({ report }: { report: LeaveBalanceReport }) {
  const { t } = useTranslation('reports');
  const { totals, settleWithinYears } = report;
  return (
    <p className="px-5 pb-3.5 text-caption text-ink-muted max-phone:px-4">
      {t('balanceTotals', { count: totals.people, days: totals.availableDays })}
      {' · '}
      {t('balanceToSettle', {
        count: totals.toSettlePeople,
        days: totals.toSettleDays,
        years: settleWithinYears,
      })}
    </p>
  );
}

function BalanceBody({
  query,
  filters,
}: {
  query: ReturnType<typeof useLeaveBalanceReport>;
  filters: LeaveBalanceFilters;
}) {
  const { t } = useTranslation('reports');
  if (query.isPending) return <Skeleton className="mx-5 mb-5 h-40" />;
  if (query.isError)
    return (
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('retry')}
        onRetry={() => void query.refetch()}
      />
    );
  return (
    <>
      {query.data.rows.length > 0 ? <BalanceSummary report={query.data} /> : null}
      <BalanceTable report={query.data} filters={filters} />
    </>
  );
}

export const ALL_BALANCES: LeaveBalanceFilters = {
  departmentId: ALL_DEPARTMENTS,
  toSettleOnly: false,
};

interface LeaveBalancesCardProps {
  filters: LeaveBalanceFilters;
  onChange: (filters: LeaveBalanceFilters) => void;
}

export function LeaveBalancesCard({ filters, onChange }: LeaveBalancesCardProps) {
  const { t } = useTranslation('reports');
  const report = useLeaveBalanceReport(filters);
  return (
    <Card>
      <CardHeader className="flex-wrap">
        <CardTitle className="text-card-title">
          {t('balances.title', { year: report.data?.year ?? '' })}
        </CardTitle>
        <span className="text-caption font-normal text-ink-muted">{t('balances.basis')}</span>
      </CardHeader>
      <BalanceFilters
        filters={filters}
        departments={report.data?.departments ?? []}
        year={report.data?.year}
        onChange={(change) => {
          onChange({ ...filters, ...change });
        }}
      />
      <BalanceBody query={report} filters={filters} />
    </Card>
  );
}
