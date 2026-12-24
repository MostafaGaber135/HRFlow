// "People" of a run: each payslip's deducted days and amounts on one row; the name opens the whole payslip.
import type { PayrollRun, PayrollRunPayslip } from '@hrflow/shared';
import { TriangleAlert, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { LinkButton } from '@/components/ui/link-button';
import {
  ResponsiveTable,
  TABLE_EDGE_INSET,
  TableCell,
  TableHead,
  TableRow,
  TableWrap,
} from '@/components/ui/table';
import { Money } from './money';
import { useDaysText } from './payroll-days';
import { RunPayslipDrawer } from './run-payslip-drawer';

function Flags({ payslip }: { payslip: PayrollRunPayslip }) {
  const { t } = useTranslation('payroll');
  const { warnings, days } = payslip.snapshot;
  const undecided = days.filter(({ outcome }) => outcome === 'undecided').length;
  return (
    <span className="flex flex-wrap gap-1.5">
      {undecided > 0 ? <Badge tone="warning">{t('undecided', { count: undecided })}</Badge> : null}
      {warnings.map((warning) => (
        <Badge
          key={warning}
          tone={warning === 'netBelowZero' ? 'danger' : 'warning'}
          icon={TriangleAlert}
        >
          {t(`warningShort.${warning}`)}
        </Badge>
      ))}
    </span>
  );
}

function PayslipRow({ payslip, onOpen }: { payslip: PayrollRunPayslip; onOpen: () => void }) {
  const { t } = useTranslation(['payroll', 'common']);
  const { locale } = useLocale();
  const daysTextOf = useDaysText();
  const { snapshot } = payslip;
  return (
    <TableRow>
      <TableCell card="title">
        <span className="grid justify-items-start gap-1 leading-[1.35]">
          <LinkButton className="text-ui" onClick={onOpen}>
            {snapshot.name[locale]}
          </LinkButton>
          <small className="text-caption text-ink-muted">
            {snapshot.department?.[locale] ?? t('common:noDepartment')}
          </small>
          <Flags payslip={payslip} />
        </span>
      </TableCell>
      <TableCell label={t('salary')}>
        <Money piasters={snapshot.salaryPiasters} />
      </TableCell>
      <TableCell label={t('deductedDays')}>{daysTextOf(snapshot.deductedHundredths)}</TableCell>
      <TableCell label={t('gross')}>
        <Money piasters={payslip.grossPiasters} />
      </TableCell>
      <TableCell label={t('deductions')}>
        <Money piasters={payslip.deductionsPiasters} />
      </TableCell>
      <TableCell label={t('net')} className="font-semibold">
        <Money piasters={payslip.netPiasters} />
      </TableCell>
    </TableRow>
  );
}

const HEADS = ['employee', 'salary', 'deductedDays', 'gross', 'deductions', 'net'] as const;

export function RunPeople({ run, editable }: { run: PayrollRun; editable: boolean }) {
  const { t } = useTranslation('payroll');
  const [openId, setOpenId] = useState<string>();
  if (run.payslips.length === 0)
    return (
      <Card>
        <EmptyState icon={Users} title={t('nobodyPaidTitle')} description={t('nobodyPaidBody')} />
      </Card>
    );
  return (
    <Card>
      <TableWrap className={TABLE_EDGE_INSET}>
        <ResponsiveTable>
          <thead>
            <TableRow>
              {HEADS.map((head) => (
                <TableHead key={head}>{t(head)}</TableHead>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {run.payslips.map((payslip) => (
              <PayslipRow
                key={payslip.userId}
                payslip={payslip}
                onOpen={() => {
                  setOpenId(payslip.userId);
                }}
              />
            ))}
          </tbody>
        </ResponsiveTable>
      </TableWrap>
      <RunPayslipDrawer
        run={run}
        payslip={run.payslips.find(({ userId }) => userId === openId)}
        editable={editable}
        onClose={() => {
          setOpenId(undefined);
        }}
      />
    </Card>
  );
}
