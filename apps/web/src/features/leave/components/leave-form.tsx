// The new-request form card: type tiles, period calendar with its read-only From/To, reason, attachment and the
// footer actions. All state lives in useLeaveForm.
import {
  earliestStart,
  MAX_LEAVE_REASON_LENGTH,
  type LeaveFormOptions,
  type LeaveTypeKey,
} from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { Info, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/input';
import { RequiredLegend } from '@/components/ui/required-legend';
import { Note } from '@/components/ui/note';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { useHolidayNames, type HolidayNames } from '@/features/holidays/api/holidays-api';
import { formatIsoDate } from '@/lib/calendar-format';
import {
  canPickDay,
  countsCalendarDays,
  lastBookableDay,
  periodDays,
  withFrom,
  withTo,
} from '../hooks/leave-period';
import type { LeaveFormState } from '../hooks/use-leave-form';
import { AttachmentField } from './attachment-field';
import { LeaveTypeTiles } from './leave-type-tiles';
import { NoticeNote } from './notice-period';
import { RangeCalendar } from './range-calendar';
import { FormServiceStartNote, TypeRules } from './type-rules';

interface LeaveFormProps {
  form: LeaveFormState;
  options: LeaveFormOptions;
}

interface PeriodEndProps {
  label: string;
  value: string;
  onChange: (day: string) => void;
  type: LeaveTypeKey;
  options: LeaveFormOptions;
  holidayNames: HolidayNames;
}

/** From or To, typed or picked with the keyboard; the calendar beside it shows the same period. */
function PeriodEnd({ label, value, onChange, type, options, holidayNames }: PeriodEndProps) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const min = earliestStart(type, options.today, options.policy);
  return (
    <Field label={label} required>
      {(control) => (
        <DateInput
          {...control}
          label={label}
          value={value}
          onChange={onChange}
          min={min}
          today={options.today}
          tooEarly={t(min < options.today ? 'pastSick' : 'pastDate', {
            date: formatIsoDate(min, locale),
          })}
          max={lastBookableDay(options)}
          isWorkingDay={(day) => canPickDay(day, type, options)}
          holidayName={(day) => holidayNames.get(day)?.[locale]}
        />
      )}
    </Field>
  );
}

function PeriodEnds({
  form,
  options,
  holidayNames,
}: LeaveFormProps & { holidayNames: HolidayNames }) {
  const { t } = useTranslation('leave');
  const { period } = form;
  return (
    <>
      <PeriodEnd
        label={t('from')}
        value={period.from}
        type={form.type}
        options={options}
        holidayNames={holidayNames}
        onChange={(from) => {
          form.setPeriod(withFrom(period, from));
        }}
      />
      <PeriodEnd
        label={t('to')}
        value={period.to}
        type={form.type}
        options={options}
        holidayNames={holidayNames}
        onChange={(to) => {
          form.setPeriod(withTo(period, to));
        }}
      />
    </>
  );
}

function PeriodField({
  form,
  options,
  holidayNames,
}: LeaveFormProps & { holidayNames: HolidayNames }) {
  const { t } = useTranslation('leave');
  const { period, datesError } = form;
  return (
    <div role="group" aria-label={t('dateRange')} className="grid gap-1.5">
      <span className="text-label">{t('dateRange')}</span>
      <div className="grid gap-4 min-[62.5rem]:grid-cols-[minmax(20rem,1fr)_minmax(0,1fr)]">
        <RangeCalendar
          type={form.type}
          period={period}
          options={options}
          onChange={form.setPeriod}
          holidayNames={holidayNames}
        />
        <div className="grid content-start gap-4">
          <PeriodEnds form={form} options={options} holidayNames={holidayNames} />
          <Note tone="info" icon={Info}>
            {t(countsCalendarDays(form.type) ? 'calendarDaysNote' : 'daysNote')}
          </Note>
          {period.from ? (
            <div className="font-semibold">
              {t(countsCalendarDays(form.type) ? 'calendarDays' : 'workingDays', {
                value: periodDays(form.type, period, options),
              })}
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
  const isDemo = useIsDemo();
  return (
    <div className="flex items-center gap-2 rounded-b-lg border-t border-border bg-muted px-5 py-3.5 max-phone:flex-wrap">
      <Button asChild variant="ghost">
        <Link to="/home">{t('cancel')}</Link>
      </Button>
      <div className="flex-1" />
      {isDemo ? null : (
        <Button
          variant="outline"
          disabled={form.pending}
          onClick={() => {
            form.save('draft');
          }}
        >
          {t('saveDraft')}
        </Button>
      )}
      <Button type="submit" disabled={form.pending}>
        <Icon icon={Send} directional />
        {t('submit')}
      </Button>
    </div>
  );
}

function ReasonAndFile({ form }: { form: LeaveFormState }) {
  const { t } = useTranslation('leave');
  return (
    <>
      <Field label={t('reason')} required error={form.reasonError}>
        {(control) => (
          <Textarea
            {...control}
            {...form.reasonField}
            placeholder={t('reasonPlaceholder')}
            maxLength={MAX_LEAVE_REASON_LENGTH}
          />
        )}
      </Field>
      {form.documentRule.allowed ? (
        <AttachmentField type={form.type} attachment={form.attachment} rule={form.documentRule} />
      ) : null}
    </>
  );
}

function FormFields({ form, options }: LeaveFormProps) {
  const { t } = useTranslation('demo');
  const isDemo = useIsDemo();
  const thisYear = Number(options.today.slice(0, 4));
  const holidayNames = useHolidayNames([thisYear, thisYear + 1]);
  return (
    <CardBody className="grid gap-4">
      <RequiredLegend />
      <FormServiceStartNote options={options} />
      <LeaveTypeTiles
        value={form.type}
        period={form.period}
        options={options}
        onChange={form.setType}
      />
      <TypeRules type={form.type} options={options} />
      <NoticeNote type={form.type} from={form.period.from} options={options} />
      <PeriodField form={form} options={options} holidayNames={holidayNames} />
      {isDemo ? (
        <Note tone="info" icon={Info}>
          {t('leaveNote')}
        </Note>
      ) : (
        <ReasonAndFile form={form} />
      )}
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
