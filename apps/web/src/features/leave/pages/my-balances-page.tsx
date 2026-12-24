// My balances: the person's own leave this leave year. Four figures (annual leave available, to settle, casual
// leave, service), the annual account year by year (entitlement, carried over, HR's adjustments, used, left) and the
// days taken of every other type. Each figure says which article it is based on. Before annual leave starts
// (Art. 124) the page says from when, instead of showing a silent zero.
import { LEAVE_CATALOGUE, type LeaveBalanceSummary, type MyLeaveBalances } from '@hrflow/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount } from '@/components/hr/day-count';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { ProrationNote } from '@/components/hr/proration-note';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { InfoTip } from '@/components/ui/info-tip';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveTable, TableCell, TableHead, TableRow, TableWrap } from '@/components/ui/table';
import { formatIsoDate } from '@/lib/calendar-format';
import { useMyBalances } from '../api/leave-api';
import { NoticeCard } from '../components/notice-period';
import { ServiceStartNote } from '../components/type-rules';

const MONTHS_PER_YEAR = 12;

function Basis({ article }: { article: string }) {
  const { t } = useTranslation('leave');
  return <InfoTip label={t('myBalances.basisLabel')}>{t('rules.basis', { article })}</InfoTip>;
}

interface FigureProps {
  label: string;
  value: ReactNode;
  caption: string;
  article: string;
}

function Figure({ label, value, caption, article }: FigureProps) {
  return (
    <Card>
      <CardBody className="grid content-start gap-1">
        <span className="flex items-center justify-between gap-2 text-body-sm text-ink-muted">
          {label}
          <Basis article={article} />
        </span>
        <b className="text-display-md tabular-nums">{value}</b>
        <small className="text-caption text-ink-muted">{caption}</small>
      </CardBody>
    </Card>
  );
}

/** "5y 3m" on the card, and the whole words for screen readers. */
function useService(months: number) {
  const { t } = useTranslation('leave');
  const years = Math.floor(months / MONTHS_PER_YEAR);
  const rest = months % MONTHS_PER_YEAR;
  const text = (
    yearsKey: 'serviceYears' | 'yearsShort',
    monthsKey: 'serviceMonths' | 'monthsShort',
  ) =>
    [
      years > 0 ? t(yearsKey, { count: years }) : '',
      rest > 0 || years === 0 ? t(monthsKey, { count: rest }) : '',
    ]
      .filter(Boolean)
      .join(' ');
  return { short: text('yearsShort', 'monthsShort'), full: text('serviceYears', 'serviceMonths') };
}

function Figures({ data }: { data: MyLeaveBalances }) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const service = useService(data.serviceMonths);
  const { casual, account } = data;
  return (
    <div className="grid grid-cols-4 gap-5 max-wide:grid-cols-2 max-phone:grid-cols-1 max-phone:gap-3.5">
      <Figure
        label={t('myBalances.available')}
        value={<DayCount days={account.available} />}
        caption={t('myBalances.availableHelp')}
        article="124"
      />
      <Figure
        label={t('myBalances.toSettle')}
        value={account.toSettle}
        caption={t('myBalances.toSettleHelp')}
        article="125"
      />
      <Figure
        label={t('myBalances.casual')}
        value={`${String(casual.usedDays)} / ${String(casual.maxDaysPerYear)}`}
        caption={t('myBalances.casualHelp', { perRequest: casual.maxDaysPerRequest })}
        article="128"
      />
      <Figure
        label={t('myBalances.service')}
        value={
          <span className="whitespace-nowrap">
            <span aria-hidden="true">{service.short}</span>
            <span className="sr-only">{service.full}</span>
          </span>
        }
        caption={t('myBalances.serviceHelp', {
          date: formatIsoDate(data.joinedOn, locale),
          tier: t(`myBalances.tiers.${data.tier}`),
        })}
        article="124"
      />
    </div>
  );
}

function YearRow({ row }: { row: MyLeaveBalances['account']['years'][number] }) {
  const { t } = useTranslation('leave');
  const columns = 'myBalances.columns';
  return (
    <TableRow>
      <TableCell label={t(`${columns}.year`)} card="title" className="font-semibold tabular-nums">
        {row.year}
      </TableCell>
      <TableCell label={t(`${columns}.entitlement`)} className="tabular-nums">
        {row.entitlementDays}
        {row.proration ? (
          <>
            <Badge tone="neutral" className="ms-2">
              {t('myBalances.prorated')}
            </Badge>
            <ProrationNote proration={row.proration} />
          </>
        ) : null}
      </TableCell>
      <TableCell label={t(`${columns}.carried`)} className="tabular-nums">
        {row.carriedOverDays}
      </TableCell>
      <TableCell label={t(`${columns}.adjusted`)} className="tabular-nums" dir="ltr">
        {row.adjustedDays > 0 ? `+${String(row.adjustedDays)}` : row.adjustedDays}
      </TableCell>
      <TableCell label={t(`${columns}.used`)} className="tabular-nums">
        {row.usedDays}
      </TableCell>
      <TableCell label={t(`${columns}.left`)} card="end" className="font-semibold tabular-nums">
        <DayCount days={row.leftDays} />
        {row.expired && row.leftDays > 0 ? (
          <Badge tone="warning" className="ms-2">
            {t('myBalances.expired')}
          </Badge>
        ) : null}
      </TableCell>
    </TableRow>
  );
}

function YearsTable({ data }: { data: MyLeaveBalances }) {
  const { t } = useTranslation('leave');
  const columns = ['year', 'entitlement', 'carried', 'adjusted', 'used', 'left'] as const;
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-card-title">{t('myBalances.yearsTitle')}</CardTitle>
      </CardHeader>
      <TableWrap>
        <ResponsiveTable>
          <thead>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column}>{t(`myBalances.columns.${column}`)}</TableHead>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {[...data.account.years].reverse().map((row) => (
              <YearRow key={row.year} row={row} />
            ))}
          </tbody>
        </ResponsiveTable>
      </TableWrap>
    </Card>
  );
}

function OtherType({ balance }: { balance: LeaveBalanceSummary }) {
  const { t } = useTranslation('attendance');
  const { t: tLeave } = useTranslation('leave');
  const { article } = LEAVE_CATALOGUE[balance.type];
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <span className="flex items-center gap-1">
        {t(`leaveType.${balance.type}`)}
        {article ? <Basis article={article} /> : null}
      </span>
      <b className="tabular-nums">{tLeave('takenDays', { count: balance.usedDays })}</b>
    </li>
  );
}

function OtherTypes({ data }: { data: MyLeaveBalances }) {
  const { t } = useTranslation('leave');
  const others = data.balances.filter(
    (balance) => balance.type !== 'annual' && balance.type !== 'casual',
  );
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-card-title">{t('myBalances.otherTypes')}</CardTitle>
      </CardHeader>
      <CardBody>
        <ul className="m-0 list-none divide-y divide-border p-0">
          {others.map((balance) => (
            <OtherType key={balance.type} balance={balance} />
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function Balances({ data }: { data: MyLeaveBalances }) {
  const { t } = useTranslation('leave');
  return (
    <div className="grid gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
      <ServiceStartNote today={data.today} joinedOn={data.joinedOn} from={data.annualFrom} />
      <Figures data={data} />
      <div className="grid grid-cols-12 gap-5 max-phone:gap-3.5">
        <div className="col-span-8 min-w-0 max-wide:col-span-12">
          <YearsTable data={data} />
        </div>
        <div className="col-span-4 min-w-0 max-wide:col-span-12">
          <OtherTypes data={data} />
        </div>
        <div className="col-span-12">
          <NoticeCard policy={data} />
        </div>
      </div>
      <p className="m-0 text-caption text-ink-muted">{t('myBalances.footnote')}</p>
    </div>
  );
}

export function MyBalancesPage() {
  const { t } = useTranslation('leave');
  const query = useMyBalances();
  return (
    <>
      <PageHeader
        title={t('myBalances.title')}
        subtitle={query.data ? t('myBalances.subtitle', { year: query.data.year }) : undefined}
      />
      {query.data ? <Balances data={query.data} /> : null}
      {query.isPending ? <Skeleton className="h-96 w-full rounded-lg" /> : null}
      {query.isError ? (
        <Card>
          <LoadError
            title={t('myBalances.errorTitle')}
            body={t('myBalances.errorBody')}
            retryLabel={t('retry')}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : null}
    </>
  );
}
