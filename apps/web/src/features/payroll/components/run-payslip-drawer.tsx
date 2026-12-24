// One person inside a run: warnings, the lines with how each was worked out, the days, and in a draft the fields typed
// in by hand (tax, social insurance) and adjustments.
import {
  ACCOUNTANT_NOTE,
  parsePounds,
  toPoundsText,
  type PayrollRun,
  type PayrollRunPayslip,
} from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Note } from '@/components/ui/note';
import { useRunChange } from '../hooks/use-change';
import { MoneyField } from './money';
import { PayslipLines } from './payslip-lines';
import { RunAdjustments } from './run-adjustments';
import { RunPersonDays } from './run-days';

interface PayslipPartProps {
  run: PayrollRun;
  payslip: PayrollRunPayslip;
  editable: boolean;
}

const textOf = (piasters: number | null) => (piasters === null ? '' : toPoundsText(piasters));
/** Empty clears the field; undefined is a text that is no amount. */
function amountOf(text: string): number | null | undefined {
  return text.trim() === '' ? null : (parsePounds(text) ?? undefined);
}

function ManualFields({ run, payslip }: PayslipPartProps) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const { change, pending } = useRunChange(run.id);
  const [tax, setTax] = useState(textOf(payslip.taxPiasters));
  const [insurance, setInsurance] = useState(textOf(payslip.insurancePiasters));
  const [taxPiasters, insurancePiasters] = [amountOf(tax), amountOf(insurance)];
  const field = { help: ACCOUNTANT_NOTE[locale] };
  const problem = (amount: number | null | undefined) =>
    amount === undefined ? t('amountInvalid') : undefined;
  return (
    <form
      noValidate
      className="grid gap-3 rounded-lg bg-muted p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (taxPiasters === undefined || insurancePiasters === undefined) return;
        const body = { userId: payslip.userId, taxPiasters, insurancePiasters };
        change({ action: 'manual', body });
      }}
    >
      <div className="grid grid-cols-2 gap-3 max-phone:grid-cols-1">
        <MoneyField
          {...field}
          label={t('tax')}
          value={tax}
          onChange={setTax}
          error={problem(taxPiasters)}
        />
        <MoneyField
          {...field}
          label={t('insurance')}
          value={insurance}
          onChange={setInsurance}
          error={problem(insurancePiasters)}
        />
      </div>
      <Button type="submit" variant="outline" className="justify-self-start" disabled={pending}>
        {t('save')}
      </Button>
    </form>
  );
}

function PayslipParts(props: PayslipPartProps) {
  const { t } = useTranslation('payroll');
  const { run, payslip, editable } = props;
  const heading = 'm-0 text-card-title';
  return (
    <div className="grid gap-6">
      {payslip.snapshot.warnings.length > 0 ? (
        <div className="grid gap-2">
          {payslip.snapshot.warnings.map((warning) => (
            <Note
              key={warning}
              tone={warning === 'netBelowZero' ? 'danger' : 'warning'}
              icon={TriangleAlert}
            >
              {t(`warning.${warning}`)}
            </Note>
          ))}
        </div>
      ) : null}
      <section className="grid gap-2">
        <h3 className={heading}>{t('lines')}</h3>
        <PayslipLines
          lines={payslip.lines}
          netPiasters={payslip.netPiasters}
          shortfallPiasters={payslip.shortfallPiasters}
        />
      </section>
      {payslip.snapshot.days.length > 0 ? (
        <section className="grid gap-2">
          <h3 className={heading}>{t('deductedDays')}</h3>
          <RunPersonDays runId={run.id} payslip={payslip} editable={editable} />
        </section>
      ) : null}
      {editable ? (
        <section className="grid gap-3">
          <h3 className={heading}>{t('taxAndInsurance')}</h3>
          <ManualFields {...props} />
        </section>
      ) : null}
      <RunAdjustments {...props} />
    </div>
  );
}

interface RunPayslipDrawerProps extends Omit<PayslipPartProps, 'payslip'> {
  payslip: PayrollRunPayslip | undefined;
  onClose: () => void;
}

export function RunPayslipDrawer({ payslip, onClose, ...props }: RunPayslipDrawerProps) {
  const { t } = useTranslation(['common', 'payroll']);
  const { locale } = useLocale();
  return (
    <Drawer
      open={payslip !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={payslip?.snapshot.name[locale] ?? ''}
      closeLabel={t('close')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('close')}
          </Button>
          {payslip && props.run.status === 'approved' ? (
            <Button asChild>
              <Link to="/payslips/$payslipId" params={{ payslipId: payslip.id }}>
                {t('payroll:openPayslip')}
              </Link>
            </Button>
          ) : null}
        </>
      }
    >
      {payslip ? <PayslipParts key={payslip.userId} payslip={payslip} {...props} /> : null}
    </Drawer>
  );
}
