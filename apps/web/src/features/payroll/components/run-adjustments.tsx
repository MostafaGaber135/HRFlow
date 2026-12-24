// Adjustments: an amount added to or taken off this month's pay, always with a reason; this is how an approved month
// is corrected.
import {
  parsePounds,
  PAYROLL_REASON_MAX_LENGTH,
  PAYROLL_REASON_MIN_LENGTH,
  type PayrollRun,
  type PayrollRunPayslip,
} from '@hrflow/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LinkButton } from '@/components/ui/link-button';
import { Select } from '@/components/ui/select';
import { useRunChange } from '../hooks/use-change';
import { Money, MoneyField } from './money';

interface AdjustmentsProps {
  run: PayrollRun;
  payslip: PayrollRunPayslip;
  editable: boolean;
}

const SIGNS = ['add', 'take'] as const;
const EMPTY = { sign: 'add', amount: '', reason: '' };

function useAdjustmentForm({ run, payslip }: AdjustmentsProps) {
  const { change, pending } = useRunChange(run.id);
  const [values, setValues] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const piasters = parsePounds(values.amount);
  const reason = values.reason.trim();
  const noReason = reason.length < PAYROLL_REASON_MIN_LENGTH;
  return {
    values,
    pending,
    amountWrong: tried && !piasters,
    reasonMissing: tried && noReason,
    set: (next: Partial<typeof EMPTY>) => {
      setValues((current) => ({ ...current, ...next }));
    },
    submit: () => {
      setTried(true);
      if (!piasters || noReason) return;
      const amountPiasters = values.sign === 'take' ? -piasters : piasters;
      const body = { userId: payslip.userId, amountPiasters, reason };
      change({ action: 'adjustments', body }, () => {
        setValues(EMPTY);
        setTried(false);
      });
    },
  };
}

function AdjustmentForm(props: AdjustmentsProps) {
  const { t } = useTranslation('payroll');
  const { values, set, submit, pending, amountWrong, reasonMissing } = useAdjustmentForm(props);
  return (
    <form
      noValidate
      className="grid gap-3 rounded-lg bg-muted p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(11.5rem,50%-0.375rem)),1fr))] gap-3">
        <Field label={t('kind')}>
          {(control) => (
            <Select
              {...control}
              value={values.sign}
              onValueChange={(sign) => {
                set({ sign });
              }}
              options={SIGNS.map((value) => ({ value, label: t(`sign.${value}`) }))}
            />
          )}
        </Field>
        <MoneyField
          label={t('amount')}
          required
          value={values.amount}
          onChange={(amount) => {
            set({ amount });
          }}
          error={amountWrong ? t('amountInvalid') : undefined}
        />
      </div>
      <Field
        label={t('reason')}
        required
        help={t('adjustmentReasonHelp')}
        error={reasonMissing ? t('reasonRequired') : undefined}
      >
        {(control) => (
          <Input
            {...control}
            value={values.reason}
            maxLength={PAYROLL_REASON_MAX_LENGTH}
            onChange={(event) => {
              set({ reason: event.target.value });
            }}
          />
        )}
      </Field>
      <Button type="submit" variant="outline" className="justify-self-start" disabled={pending}>
        {t('addAdjustment')}
      </Button>
    </form>
  );
}

export function RunAdjustments(props: AdjustmentsProps) {
  const { t } = useTranslation('payroll');
  const { run, payslip, editable } = props;
  const { change, pending } = useRunChange(run.id);
  if (!editable && payslip.adjustments.length === 0) return null;
  return (
    <section className="grid gap-3">
      <h3 className="m-0 text-card-title">{t('adjustments')}</h3>
      {payslip.adjustments.length > 0 ? (
        <ul className="m-0 list-none divide-y divide-border p-0">
          {payslip.adjustments.map(({ id, amountPiasters, reason }) => (
            <li key={id} className="flex items-center justify-between gap-3 py-2 text-body-sm">
              <span className="grid min-w-0">
                <Money piasters={amountPiasters} className="font-semibold" />
                <bdi className="text-caption text-ink-muted wrap-anywhere">{reason}</bdi>
              </span>
              {editable ? (
                <LinkButton
                  disabled={pending}
                  onClick={() => {
                    change({ action: 'removeAdjustment', id });
                  }}
                >
                  {t('remove')}
                </LinkButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {editable ? <AdjustmentForm {...props} /> : null}
    </section>
  );
}
