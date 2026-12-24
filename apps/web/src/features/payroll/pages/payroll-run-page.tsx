// One month's payroll: where it stands, what still has to be settled, its totals, and in tabs the people with their
// amounts and every deducted day with its reason.
import type { PayrollRun } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import {
  CalendarMinus,
  ChevronLeft,
  CircleHelp,
  Clock,
  Lock,
  Minus,
  RefreshCw,
  UserX,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { KpiCard, KpiGridSkeleton, KpiMoneyGrid } from '@/components/hr/kpi-card';
import { PageHeader } from '@/components/hr/page-header';
import { Icon } from '@/components/ui/icon';
import { Note } from '@/components/ui/note';
import { Skeleton } from '@/components/ui/skeleton';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { formatMonthYear } from '@/lib/calendar-format';
import { formatDate, formatShortDateTime } from '@/lib/format';
import { usePayrollRun } from '../api/payroll-api';
import { Money } from '../components/money';
import { useDaysText } from '../components/payroll-days';
import { PayrollLoadError } from '../components/payroll-load-error';
import { RunActions } from '../components/run-actions';
import { RunDays } from '../components/run-days';
import { RunPeople } from '../components/run-people';
import { RunStatusBadge } from '../components/run-status-badge';
import { RunSuggestions } from '../components/run-suggestions';
import { useCanChangePayroll } from '../hooks/use-can-change';
import { runNotes, undecidedDays, type RunNote } from '../run-notes';
import { DemoNote } from './payroll-page';

const NOTE_LOOK: Record<RunNote, { tone: 'info' | 'warning'; icon: LucideIcon }> = {
  outdated: { tone: 'warning', icon: RefreshCw },
  undecided: { tone: 'warning', icon: CircleHelp },
  monthOpen: { tone: 'info', icon: Clock },
  withoutSalary: { tone: 'warning', icon: UserX },
  locked: { tone: 'info', icon: Lock },
};

function Notes({ run }: { run: PayrollRun }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const names = new Intl.ListFormat(locale, { type: 'conjunction' }).format(
    run.withoutSalary.map(({ name }) => name[locale]),
  );
  return runNotes(run).map((note) => (
    <Note key={note} {...NOTE_LOOK[note]}>
      {note === 'undecided'
        ? t('undecidedNote', { count: undecidedDays(run) })
        : t(`note.${note}`, {
            names,
            date: run.approvedAt ? formatDate(new Date(run.approvedAt), locale) : '',
          })}
    </Note>
  ));
}

function Totals({ run }: { run: PayrollRun }) {
  const { t } = useTranslation('payroll');
  const daysTextOf = useDaysText();
  const days = run.payslips.reduce((sum, { snapshot }) => sum + snapshot.deductedHundredths, 0);
  // A long amount may put the currency on a second line; it never leaves its card.
  const amount = (piasters: number) => (
    <Money piasters={piasters} className="block text-title-md whitespace-normal" />
  );
  return (
    <KpiMoneyGrid>
      <KpiCard tone="info" icon={Users} label={t('people')} value={run.totals.people} />
      <KpiCard
        tone="info"
        icon={CalendarMinus}
        label={t('deductedDays')}
        value={<span className="text-title-md">{daysTextOf(days)}</span>}
      />
      <KpiCard
        tone="info"
        icon={Minus}
        className="max-phone:col-span-2"
        label={t('deductions')}
        value={amount(run.totals.deductionsPiasters)}
      />
      <KpiCard
        tone="info"
        icon={Wallet}
        className="max-phone:col-span-2"
        label={t('net')}
        value={amount(run.totals.netPiasters)}
      />
    </KpiMoneyGrid>
  );
}

const TABS = ['people', 'days'] as const;

function RunView({ run }: { run: PayrollRun }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const canChange = useCanChangePayroll();
  const editable = canChange && run.status === 'draft';
  const [tab, setTab] = useState<(typeof TABS)[number]>('people');
  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t('runTitle', { month: formatMonthYear(run.month, locale) })}
            <RunStatusBadge status={run.status} />
          </span>
        }
        subtitle={t('calculatedAt', {
          time: formatShortDateTime(new Date(run.calculatedAt), locale),
        })}
        action={<RunActions run={run} canChange={canChange} />}
      />
      <DemoNote />
      <div className="grid gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
        <Notes run={run} />
        <Totals run={run} />
        <RunSuggestions run={run} editable={editable} />
        <Tabs
          label={t('runTitle', { month: formatMonthYear(run.month, locale) })}
          value={tab}
          onValueChange={setTab}
          tabs={TABS.map((value) => ({ value, label: t(`runTabs.${value}`) }))}
        >
          <TabPanel value="people">
            <RunPeople run={run} editable={editable} />
          </TabPanel>
          <TabPanel value="days">
            <RunDays run={run} editable={editable} />
          </TabPanel>
        </Tabs>
      </div>
    </>
  );
}

function RunSkeleton() {
  return (
    <div className="grid gap-5">
      <KpiGridSkeleton />
      <Skeleton className="h-96 w-full rounded-lg" />
    </div>
  );
}

export function PayrollRunPage({ runId }: { runId: string }) {
  const { t } = useTranslation('payroll');
  const query = usePayrollRun(runId);
  return (
    <>
      <Link
        to="/admin/payroll"
        className="tap mb-3 inline-flex items-center gap-1 text-ui-sm font-semibold text-primary hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Icon icon={ChevronLeft} size="sm" directional />
        {t('backToPayroll')}
      </Link>
      {query.data ? <RunView run={query.data} /> : null}
      {query.isPending ? <RunSkeleton /> : null}
      {query.isError && !query.data ? (
        <PayrollLoadError onRetry={() => void query.refetch()} />
      ) : null}
    </>
  );
}
