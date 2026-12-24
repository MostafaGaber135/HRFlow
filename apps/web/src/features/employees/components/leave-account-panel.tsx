// "Annual leave account" in the employee drawer (lv.pol): each leave year's entitlement, used and left days, what
// must be settled, and HR's manual adjustments with their reasons. Adjusting adds a row; it never edits used days.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  MAX_ADJUSTMENT_REASON_LENGTH,
  leaveAdjustmentInputSchema,
  type LeaveAccountView,
  type LeaveAdjustmentInput,
} from '@hrflow/shared';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount, dayCountText } from '@/components/hr/day-count';
import { ProrationNote } from '@/components/hr/proration-note';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { RequiredLegend } from '@/components/ui/required-legend';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { formatIsoDate } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import { useErrorText } from '@/lib/use-error-text';
import { useAdjustLeave, useLeaveAccount } from '../api/employee-leave-api';
import { EmployeesError } from './employees-table';

const HEAD_CLASS = 'py-1.5 text-start font-semibold';

function AccountHead() {
  const { t } = useTranslation('employees');
  const columns = ['year', 'entitlement', 'added', 'used', 'left'] as const;
  return (
    <thead>
      <tr className="text-ink-muted">
        {columns.map((column) => (
          <th key={column} scope="col" className={HEAD_CLASS}>
            {t(`account.${column}`)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function AccountRow({ year }: { year: LeaveAccountView['years'][number] }) {
  const { t } = useTranslation('employees');
  return (
    <tr className="border-t border-border">
      <th scope="row" className={HEAD_CLASS}>
        {year.year}
      </th>
      <td className="py-1.5">
        {year.entitlementDays}{' '}
        <small className="text-ink-muted">({t(`account.tier.${year.tier}`)})</small>
        {year.proration ? <ProrationNote proration={year.proration} /> : null}
      </td>
      <td className="py-1.5" dir="ltr">
        {year.adjustedDays + year.carriedOverDays}
      </td>
      <td className="py-1.5">{year.usedDays}</td>
      <td className="py-1.5">
        <DayCount days={year.leftDays} />
        {year.expired && year.leftDays > 0 ? (
          <small className="ms-1 text-warning">{t('account.toSettle')}</small>
        ) : null}
      </td>
    </tr>
  );
}

function AccountYears({ account }: { account: LeaveAccountView }) {
  const { t } = useTranslation('employees');
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-body-sm max-[20.5rem]:text-micro">
        <caption className="sr-only">{t('account.title')}</caption>
        <AccountHead />
        <tbody className="tabular-nums">
          {account.years.map((year) => (
            <AccountRow key={year.year} year={year} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useAdjustForm(employeeId: string, currentYear: number) {
  const { t } = useTranslation(['employees', 'errors']);
  const errorText = useErrorText();
  const adjust = useAdjustLeave(employeeId);
  const empty = { year: currentYear, days: 1, reason: '' };
  const form = useForm<LeaveAdjustmentInput>({
    resolver: zodResolver(leaveAdjustmentInputSchema),
    defaultValues: empty,
  });
  const submit = form.handleSubmit((input) => {
    adjust.mutate(input, {
      onSuccess: () => {
        form.reset(empty);
        notify.success(t('account.saved'));
      },
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  });
  return { form, submit, pending: adjust.isPending };
}

type AdjustFormState = ReturnType<typeof useAdjustForm>['form'];

function YearField({ form, years }: { form: AdjustFormState; years: readonly number[] }) {
  const { t } = useTranslation('employees');
  return (
    <Controller
      control={form.control}
      name="year"
      render={({ field }) => (
        <Field label={t('account.year')} required>
          {(control) => (
            <Select
              {...control}
              value={String(field.value)}
              onValueChange={(value) => {
                field.onChange(Number(value));
              }}
              options={years.map((year) => ({ value: String(year), label: String(year) }))}
            />
          )}
        </Field>
      )}
    />
  );
}

function DaysField({ form }: { form: AdjustFormState }) {
  const { t } = useTranslation('employees');
  return (
    <Field
      label={t('account.days')}
      required
      help={t('account.daysHelp')}
      error={form.formState.errors.days && t('account.daysInvalid')}
    >
      {(control) => (
        <Input
          {...control}
          type="number"
          dir="ltr"
          {...form.register('days', { valueAsNumber: true })}
        />
      )}
    </Field>
  );
}

function AdjustForm({ employeeId, account }: { employeeId: string; account: LeaveAccountView }) {
  const { t } = useTranslation('employees');
  const { form, submit, pending } = useAdjustForm(employeeId, account.currentYear);
  const years = [...account.years.map((year) => year.year), account.currentYear + 1];
  const { errors } = form.formState;
  return (
    <form noValidate className="grid gap-3" onSubmit={(event) => void submit(event)}>
      <RequiredLegend />
      <div className="grid grid-cols-2 gap-4">
        <YearField form={form} years={years} />
        <DaysField form={form} />
      </div>
      <Field
        label={t('account.reason')}
        required
        error={errors.reason && t('account.reasonRequired')}
      >
        {(control) => (
          <Textarea
            {...control}
            {...form.register('reason')}
            maxLength={MAX_ADJUSTMENT_REASON_LENGTH}
          />
        )}
      </Field>
      <div>
        <Button type="submit" variant="outline" disabled={pending}>
          {t('account.adjust')}
        </Button>
      </div>
    </form>
  );
}

function Adjustments({ account }: { account: LeaveAccountView }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  if (account.adjustments.length === 0) return null;
  const date = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
  });
  return (
    <ul className="m-0 grid list-none gap-2 p-0 text-body-sm">
      {account.adjustments.map((adjustment) => (
        <li key={adjustment.id} className="rounded-md bg-muted px-3 py-2">
          <b dir="ltr">{adjustment.days > 0 ? `+${String(adjustment.days)}` : adjustment.days}</b>{' '}
          {t('account.forYear', { year: adjustment.year })} ·{' '}
          <span dir="auto">{adjustment.reason}</span>
          <div className="text-caption text-ink-muted">
            {adjustment.by?.name[locale] ?? t('account.unknownAuthor')} ·{' '}
            {date.format(new Date(adjustment.at))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** What can be taken now, or the day annual leave starts while it is still ahead (Art. 124). */
function AvailableNow({ account }: { account: LeaveAccountView }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const { available, toSettle, annualStartsOn } = account;
  const settle = toSettle > 0 ? ` · ${t('account.toSettleDays', { days: toSettle })}` : '';
  if (annualStartsOn)
    return (
      <p className="m-0 text-body-sm">
        {t('account.startsOn', { date: formatIsoDate(annualStartsOn, locale) })}
        {settle}
      </p>
    );
  return (
    <p className={cn('m-0 text-body-sm', available < 0 && 'font-semibold text-danger')}>
      {t('account.available', { days: dayCountText(available) })}
      {settle}
    </p>
  );
}

export function LeaveAccountPanel({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation('employees');
  const query = useLeaveAccount(employeeId, true);
  const account = query.data;
  return (
    <section aria-labelledby={`${employeeId}-account`} className="grid gap-3">
      <h3 id={`${employeeId}-account`} className="m-0 text-card-title">
        {t('account.title')}
      </h3>
      {account ? (
        <>
          <AvailableNow account={account} />
          <AccountYears account={account} />
          <Adjustments account={account} />
          <AdjustForm employeeId={employeeId} account={account} />
        </>
      ) : query.isPending ? (
        <Skeleton className="h-32" />
      ) : (
        <EmployeesError onRetry={() => void query.refetch()} />
      )}
    </section>
  );
}
