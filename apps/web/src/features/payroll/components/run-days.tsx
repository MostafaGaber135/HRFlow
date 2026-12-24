// "Deducted days" of a run: every person's days with the reason, their total, and in a draft the owner's choice for
// each day. "Don't deduct" always asks for a reason.
import {
  PAYROLL_REASON_MAX_LENGTH,
  PAYROLL_REASON_MIN_LENGTH,
  type PayrollDay,
  type PayrollRun,
  type PayrollRunPayslip,
} from '@hrflow/shared';
import { CalendarCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatIsoDate } from '@/lib/calendar-format';
import { useRunChange } from '../hooks/use-change';
import { DayRow, useDaysText } from './payroll-days';

interface DayProps {
  runId: string;
  userId: string;
  day: PayrollDay;
}

function WaiveForm({ runId, userId, day, onDone }: DayProps & { onDone: () => void }) {
  const { t } = useTranslation(['payroll', 'common']);
  const { change, pending } = useRunChange(runId);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const missing = reason.trim().length < PAYROLL_REASON_MIN_LENGTH;
  return (
    <form
      noValidate
      className="flex w-full flex-wrap items-start gap-2 rounded-lg bg-muted p-3"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (missing) return;
        const body = { userId, date: day.date, choice: 'waive' as const, reason };
        change({ action: 'days', body }, onDone);
      }}
    >
      <Field
        label={t('waiveReason')}
        required
        className="min-w-55 flex-1"
        help={t('waiveReasonHelp')}
        error={tried && missing ? t('reasonRequired') : undefined}
      >
        {(control) => (
          <Input
            {...control}
            autoFocus
            value={reason}
            maxLength={PAYROLL_REASON_MAX_LENGTH}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        )}
      </Field>
      <span className="mt-6.5 flex gap-2">
        <Button type="submit" disabled={pending}>
          {t('waive')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('common:cancel')}
        </Button>
      </span>
    </form>
  );
}

const asksOwner = ({ reason }: PayrollDay) =>
  reason === 'pendingLate' || reason === 'pendingNoBalance';

/** What can still be chosen: deduct or not, or taking a choice back. */
function DayActions({ runId, userId, day, onWaive }: DayProps & { onWaive: () => void }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const { change, pending } = useRunChange(runId);
  const choose = (choice: 'deduct' | 'reset') => {
    change({ action: 'days', body: { userId, date: day.date, choice } });
  };
  const about = (label: string) => `${label}: ${formatIsoDate(day.date, locale)}`;
  const chosen = day.outcome === 'waived' || (asksOwner(day) && day.outcome === 'deducted');
  const common = { size: 'sm', variant: 'outline', disabled: pending } as const;
  return (
    <>
      {day.outcome === 'undecided' ? (
        <Button
          {...common}
          aria-label={about(t('deduct'))}
          onClick={() => {
            choose('deduct');
          }}
        >
          {t('deduct')}
        </Button>
      ) : null}
      {day.outcome === 'waived' ? null : (
        <Button {...common} aria-label={about(t('waive'))} onClick={onWaive}>
          {t('waive')}
        </Button>
      )}
      {chosen ? (
        <Button
          {...common}
          variant="ghost"
          aria-label={about(t('undoChoice'))}
          onClick={() => {
            choose('reset');
          }}
        >
          {t('undoChoice')}
        </Button>
      ) : null}
    </>
  );
}

function RunDay({
  reason,
  editable,
  ...day
}: DayProps & { reason: string | undefined; editable: boolean }) {
  const { t } = useTranslation('payroll');
  const [waiving, setWaiving] = useState(false);
  return (
    <DayRow
      day={day.day}
      note={
        reason ? (
          <span className="wrap-anywhere">
            {t('waivedBecause')} <bdi>{reason}</bdi>
          </span>
        ) : null
      }
      actions={
        !editable || day.day.outcome === 'kept' ? null : waiving ? (
          <WaiveForm
            {...day}
            onDone={() => {
              setWaiving(false);
            }}
          />
        ) : (
          <DayActions
            {...day}
            onWaive={() => {
              setWaiving(true);
            }}
          />
        )
      }
    />
  );
}

interface PersonDaysProps {
  runId: string;
  payslip: PayrollRunPayslip;
  editable: boolean;
}

export function RunPersonDays({ runId, payslip, editable }: PersonDaysProps) {
  return (
    <ul className="m-0 list-none divide-y divide-border p-0">
      {payslip.snapshot.days.map((day) => (
        <RunDay
          key={`${day.date}-${day.reason}`}
          runId={runId}
          userId={payslip.userId}
          day={day}
          editable={editable}
          reason={payslip.waiveReasons[day.date]}
        />
      ))}
    </ul>
  );
}

export function RunDays({ run, editable }: { run: PayrollRun; editable: boolean }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const daysTextOf = useDaysText();
  const withDays = run.payslips.filter(({ snapshot }) => snapshot.days.length > 0);
  if (withDays.length === 0)
    return (
      <Card>
        <EmptyState icon={CalendarCheck} title={t('noDaysTitle')} description={t('noDaysBody')} />
      </Card>
    );
  return withDays.map((payslip) => (
    <Card key={payslip.id}>
      <CardHeader>
        <CardTitle className="text-card-title">{payslip.snapshot.name[locale]}</CardTitle>
        <span className="text-body-sm text-ink-muted">
          {t('deductedDays')}: <b>{daysTextOf(payslip.snapshot.deductedHundredths)}</b>
        </span>
      </CardHeader>
      <CardBody className="py-2 max-phone:py-2">
        <RunPersonDays runId={run.id} payslip={payslip} editable={editable} />
      </CardBody>
    </Card>
  ));
}
