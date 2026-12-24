// "Months": every run with its totals, newest first, and the button that starts the next one.
import type { PayrollRunList, PayrollRunRow } from '@hrflow/shared';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ResponsiveTable,
  TABLE_EDGE_INSET,
  TableCell,
  TableHead,
  TableRow,
  TableWrap,
} from '@/components/ui/table';
import { notify } from '@/components/ui/toast';
import { formatIsoDate, formatMonthYear } from '@/lib/calendar-format';
import { useErrorText } from '@/lib/use-error-text';
import { usePayrollRuns, useStartRun } from '../api/payroll-api';
import { useCanChangePayroll } from '../hooks/use-can-change';
import { Money } from './money';
import { PayrollLoadError } from './payroll-load-error';
import { RunStatusBadge } from './run-status-badge';

function StartRun({ months, startedOn }: { months: readonly string[]; startedOn: string }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const start = useStartRun();
  // The month that has just ended, when it is still open; otherwise the newest there is.
  const [picked, setPicked] = useState<string>();
  const month = picked && months.includes(picked) ? picked : (months[1] ?? months[0]);
  if (!month) return null;
  return (
    <div className="grid justify-items-end gap-1 max-phone:justify-items-start">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label={t('month')}
          className="w-45"
          value={month}
          onValueChange={setPicked}
          options={months.map((value) => ({ value, label: formatMonthYear(value, locale) }))}
        />
        <Button
          disabled={start.isPending}
          onClick={() => {
            start.mutate(month, {
              onSuccess: ({ id }) => {
                void navigate({ to: '/admin/payroll/$runId', params: { runId: id } });
              },
              onError: (error) => {
                notify.danger(errorText(error));
              },
            });
          }}
        >
          <Icon icon={Plus} />
          {t('startRun')}
        </Button>
      </div>
      <p className="m-0 text-caption text-ink-muted">
        {t('firstMonth.company', { date: formatIsoDate(startedOn, locale) })}
      </p>
    </div>
  );
}

function RunRow({ run }: { run: PayrollRunRow }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  return (
    <TableRow>
      <TableCell card="title">
        <Link
          to="/admin/payroll/$runId"
          params={{ runId: run.id }}
          className="tap inline-block font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {formatMonthYear(run.month, locale)}
        </Link>
      </TableCell>
      <TableCell card="end">
        <RunStatusBadge status={run.status} />
      </TableCell>
      <TableCell label={t('people')} className="tabular-nums">
        {run.totals.people}
      </TableCell>
      <TableCell label={t('gross')}>
        <Money piasters={run.totals.grossPiasters} />
      </TableCell>
      <TableCell label={t('deductions')}>
        <Money piasters={run.totals.deductionsPiasters} />
      </TableCell>
      <TableCell label={t('net')} className="font-semibold">
        <Money piasters={run.totals.netPiasters} />
      </TableCell>
    </TableRow>
  );
}

function RunsTable({ runs }: { runs: PayrollRunList['runs'] }) {
  const { t } = useTranslation('payroll');
  const heads = ['month', 'statusHead', 'people', 'gross', 'deductions', 'net'] as const;
  return (
    <TableWrap className={TABLE_EDGE_INSET}>
      <ResponsiveTable>
        <thead>
          <TableRow>
            {heads.map((head) => (
              <TableHead key={head}>{t(head)}</TableHead>
            ))}
          </TableRow>
        </thead>
        <tbody>
          {runs.map((run) => (
            <RunRow key={run.id} run={run} />
          ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}

export function RunsTab() {
  const { t } = useTranslation('payroll');
  const query = usePayrollRuns();
  const canChange = useCanChangePayroll();
  if (query.isPending) return <Skeleton className="h-80 w-full rounded-lg" />;
  if (query.isError) return <PayrollLoadError onRetry={() => void query.refetch()} />;
  const { runs, openMonths, startedOn } = query.data;
  return (
    <Card>
      <CardHeader className="flex-wrap">
        <CardTitle className="text-card-title">{t('tabs.runs')}</CardTitle>
        {canChange ? <StartRun months={openMonths} startedOn={startedOn} /> : null}
      </CardHeader>
      {runs.length > 0 ? (
        <RunsTable runs={runs} />
      ) : (
        <EmptyState icon={Wallet} title={t('noRunsTitle')} description={t('noRunsBody')} />
      )}
    </Card>
  );
}
