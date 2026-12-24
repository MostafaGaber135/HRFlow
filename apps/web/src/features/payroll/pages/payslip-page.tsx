// One payslip: whose, for which days, every line with how it was worked out, the deducted days, and the PDF in the
// page's language. Everything comes from what was stored when the month was approved.
import type { Payslip } from '@hrflow/shared';
import { ArrowDownToLine } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { PageHeader } from '@/components/hr/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { formatDateRange, formatMonthYear } from '@/lib/calendar-format';
import { Ltr } from '@/lib/bidi';
import { ApiRequestError } from '@/lib/api-client';
import { useErrorText } from '@/lib/use-error-text';
import { usePayslip, usePayslipPdf } from '../api/my-pay-api';
import { Money } from '../components/money';
import { PayrollDays, useDaysText } from '../components/payroll-days';
import { PayrollLoadError } from '../components/payroll-load-error';
import { PayslipNotFound } from '../components/payslip-not-found';
import { PayslipLines } from '../components/payslip-lines';
import { RunStatusBadge } from '../components/run-status-badge';

const NO_VALUE = '—';

function PdfButton({ payslip }: { payslip: Payslip }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const errorText = useErrorText();
  const pdf = usePayslipPdf();
  return (
    <Button
      variant="outline"
      disabled={pdf.isPending}
      onClick={() => {
        pdf.mutate(
          { payslip, locale },
          {
            onSuccess: () => {
              notify.success(t('fileReady'));
            },
            onError: (error) => {
              notify.danger(errorText(error));
            },
          },
        );
      }}
    >
      <Icon icon={ArrowDownToLine} />
      PDF
    </Button>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-body-sm text-ink-muted">{label}</dt>
      <dd className="m-0 min-w-0 font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function Facts({ payslip }: { payslip: Payslip }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const daysTextOf = useDaysText();
  const { snapshot } = payslip;
  return (
    <Card>
      <CardBody>
        <dl className="m-0 grid grid-cols-3 gap-x-6 gap-y-4 max-wide:grid-cols-2">
          <Fact label={t('employee')}>{snapshot.name[locale]}</Fact>
          <Fact label={t('employeeNumber')}>
            <Ltr>{snapshot.employeeNumber}</Ltr>
          </Fact>
          <Fact label={t('company')}>{snapshot.company[locale]}</Fact>
          <Fact label={t('jobTitle')}>{snapshot.jobTitle ?? NO_VALUE}</Fact>
          <Fact label={t('department')}>{snapshot.department?.[locale] ?? NO_VALUE}</Fact>
          <Fact label={t('period')}>{formatDateRange(snapshot.from, snapshot.to, locale)}</Fact>
          <Fact label={t('salary')}>
            <Money piasters={snapshot.salaryPiasters} />
          </Fact>
          <Fact label={t('deductedDays')}>{daysTextOf(snapshot.deductedHundredths)}</Fact>
          <Fact label={t('attended')}>{snapshot.attendance.attended}</Fact>
        </dl>
      </CardBody>
    </Card>
  );
}

function PayslipView({ payslip }: { payslip: Payslip }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const { snapshot, lines, netPiasters, shortfallPiasters } = payslip;
  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t('payslipTitle', { month: formatMonthYear(payslip.month, locale) })}
            <RunStatusBadge status={payslip.status} />
          </span>
        }
        subtitle={t('payslipSubtitle')}
        action={<PdfButton payslip={payslip} />}
      />
      <div className="grid gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
        <Facts payslip={payslip} />
        <Card>
          <CardHeader>
            <CardTitle className="text-card-title">{t('lines')}</CardTitle>
          </CardHeader>
          <CardBody>
            <PayslipLines {...{ lines, netPiasters, shortfallPiasters }} />
          </CardBody>
        </Card>
        {snapshot.days.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-card-title">{t('deductedDays')}</CardTitle>
            </CardHeader>
            <CardBody className="py-2 max-phone:py-2">
              <PayrollDays days={snapshot.days} />
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function Problem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  // An id that is not one is refused before it is looked up: to the reader it is the same dead address.
  const missing =
    error instanceof ApiRequestError && ['NOT_FOUND', 'VALIDATION_FAILED'].includes(error.code);
  return missing ? <PayslipNotFound /> : <PayrollLoadError onRetry={onRetry} />;
}

export function PayslipPage({ payslipId }: { payslipId: string }) {
  const query = usePayslip(payslipId);
  return (
    <div className="mx-auto max-w-narrow">
      {query.data ? <PayslipView payslip={query.data} /> : null}
      {query.isPending ? <Skeleton className="h-96 w-full rounded-lg" /> : null}
      {query.isError ? <Problem error={query.error} onRetry={() => void query.refetch()} /> : null}
    </div>
  );
}
