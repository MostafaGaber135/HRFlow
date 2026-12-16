// The new-request form card: type tiles, period calendar with its read-only From/To, reason, attachment and the
// footer actions. All state lives in useLeaveForm.
import { MAX_LEAVE_REASON_LENGTH, type LeaveFormOptions } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { Info, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input, Textarea } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { formatIsoDate } from '@/lib/calendar-format';
import { periodDays } from '../hooks/leave-period';
import type { LeaveFormState } from '../hooks/use-leave-form';
import { AttachmentField } from './attachment-field';
import { LeaveTypeTiles } from './leave-type-tiles';
import { RangeCalendar } from './range-calendar';

interface LeaveFormProps {
  form: LeaveFormState;
  options: LeaveFormOptions;
}

function PickedDate({ label, date }: { label: string; date: string }) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  return (
    <Field label={label}>
      {(control) => (
        <Input
          {...control}
          readOnly
          value={date ? formatIsoDate(date, locale) : ''}
          placeholder={t('pickOnCalendar')}
        />
      )}
    </Field>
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
          <PickedDate label={t('from')} date={period.from} />
          <PickedDate label={t('to')} date={period.to} />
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
