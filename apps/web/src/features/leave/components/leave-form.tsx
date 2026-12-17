// The new-request form card: type tiles, period calendar with its read-only From/To, reason, attachment and the
// footer actions. All state lives in useLeaveForm.
import { isWorkingDay, MAX_LEAVE_REASON_LENGTH, type LeaveFormOptions } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { Info, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { lastBookableDay, periodDays, withFrom, withTo } from '../hooks/leave-period';
import type { LeaveFormState } from '../hooks/use-leave-form';
import { AttachmentField } from './attachment-field';
import { LeaveTypeTiles } from './leave-type-tiles';
import { RangeCalendar } from './range-calendar';

interface LeaveFormProps {
  form: LeaveFormState;
  options: LeaveFormOptions;
}

interface PeriodEndProps {
  label: string;
  value: string;
  onChange: (day: string) => void;
  options: LeaveFormOptions;
}

/** From or To, typed or picked with the keyboard; the calendar beside it shows the same period. */
function PeriodEnd({ label, value, onChange, options }: PeriodEndProps) {
  return (
    <Field label={label}>
      {(control) => (
        <DateInput
          {...control}
          label={label}
          value={value}
          onChange={onChange}
          min={options.today}
          max={lastBookableDay(options)}
          isWorkingDay={(day) => isWorkingDay(day, options.calendar)}
        />
      )}
    </Field>
  );
}

function PeriodEnds({ form, options }: LeaveFormProps) {
  const { t } = useTranslation('leave');
  const { period } = form;
  return (
    <>
      <PeriodEnd
        label={t('from')}
        value={period.from}
        options={options}
        onChange={(from) => {
          form.setPeriod(withFrom(period, from));
        }}
      />
      <PeriodEnd
        label={t('to')}
        value={period.to}
        options={options}
        onChange={(to) => {
          form.setPeriod(withTo(period, to));
        }}
      />
    </>
  );
}

function PeriodField({ form, options }: LeaveFormProps) {
  const { t } = useTranslation('leave');
  const { period, datesError } = form;
  return (
    <div role="group" aria-label={t('dateRange')} className="grid gap-1.5">
      <span className="text-label">{t('dateRange')}</span>
      <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
        <RangeCalendar period={period} options={options} onChange={form.setPeriod} />
        <div className="grid content-start gap-4">
          <PeriodEnds form={form} options={options} />
          <Note tone="info" icon={Info}>
            {t('daysNote')}
          </Note>
          {period.from ? (
            <div className="font-semibold">
              {t('workingDays', { value: periodDays(period, options) })}
            </div>
          ) : null}
        </div>
      </div>
      {datesError ? (
        <span role="alert" className="text-caption text-danger">
          {datesError}
        </span>
      ) : null}
    </div>
  );
}

function FormFooter({ form }: { form: LeaveFormState }) {
  const { t } = useTranslation('leave');
  return (
    <div className="flex items-center gap-2 rounded-b-lg border-t border-border bg-muted px-5 py-3.5 max-phone:flex-wrap">
      <Button asChild variant="ghost">
        <Link to="/home">{t('cancel')}</Link>
      </Button>
      <div className="flex-1" />
      <Button
        variant="outline"
        disabled={form.pending}
        onClick={() => {
          form.save('draft');
        }}
      >
        {t('saveDraft')}
      </Button>
      <Button type="submit" disabled={form.pending}>
        <Icon icon={Send} directional />
        {t('submit')}
      </Button>
    </div>
  );
}

function FormFields({ form, options }: LeaveFormProps) {
  const { t } = useTranslation('leave');
  return (
    <CardBody className="grid gap-4">
      <LeaveTypeTiles
        value={form.type}
        period={form.period}
        options={options}
        onChange={form.setType}
      />
      <PeriodField form={form} options={options} />
      <Field label={t('reason')} error={form.reasonError}>
        {(control) => (
          <Textarea
            {...control}
            {...form.reasonField}
            placeholder={t('reasonPlaceholder')}
            maxLength={MAX_LEAVE_REASON_LENGTH}
          />
        )}
      </Field>
      {options.attachmentsAllowed ? (
        <AttachmentField type={form.type} attachment={form.attachment} rule={form.attachmentRule} />
      ) : null}
    </CardBody>
  );
}

export function LeaveForm({ form, options }: LeaveFormProps) {
  return (
    <Card>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.save('submit');
        }}
      >
        <FormFields form={form} options={options} />
        <FormFooter form={form} />
      </form>
    </Card>
  );
}
