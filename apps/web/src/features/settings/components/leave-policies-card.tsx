// The company leave policy, based on Labour Law 14 of 2025 (pending legal review). Every value shows the article it
// comes from and the legal limit; the shared schema refuses a value less generous than the law, and the message
// says which limit it broke. A company may always be more generous.
import {
  BELOW_LEGAL_MINIMUM,
  LEAVE_POLICY_RULES,
  MAX_NOTICE_DAYS,
  type LeavePolicyField,
} from '@hrflow/shared';
import { Scale } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { Select } from '@/components/ui/select';
import type { SettingsForm } from '../hooks/use-settings-form';
import { SettingsCard } from './settings-card';

type FieldLabel =
  | 'annualFirstYearDays'
  | 'annualMinServiceMonths'
  | 'annualDays'
  | 'annualSeniorDays'
  | 'annualDisabilityDays'
  | 'annualHardshipExtraDays'
  | 'casualMaxDaysPerYear'
  | 'casualMaxDaysPerRequest'
  | 'settleWithinYears'
  | 'examNoticeDays'
  | 'childbirthMaxTimes'
  | 'hajjCalendarDays'
  | 'maternityMonths'
  | 'maternityMaxTimes';

const GROUPS: readonly {
  title: 'annual' | 'casual' | 'settlement' | 'otherTypes';
  fields: readonly [LeavePolicyField, FieldLabel][];
}[] = [
  {
    title: 'annual',
    fields: [
      ['annual.firstYearDays', 'annualFirstYearDays'],
      ['annual.days', 'annualDays'],
      ['annual.seniorDays', 'annualSeniorDays'],
      ['annual.disabilityDays', 'annualDisabilityDays'],
      ['annual.hardshipExtraDays', 'annualHardshipExtraDays'],
    ],
  },
  {
    title: 'casual',
    fields: [
      ['casual.maxDaysPerYear', 'casualMaxDaysPerYear'],
      ['casual.maxDaysPerRequest', 'casualMaxDaysPerRequest'],
    ],
  },
  {
    title: 'settlement',
    fields: [
      ['annual.minServiceMonths', 'annualMinServiceMonths'],
      ['settleWithinYears', 'settleWithinYears'],
    ],
  },
  {
    title: 'otherTypes',
    fields: [
      ['exam.noticeDays', 'examNoticeDays'],
      ['childbirth.maxTimes', 'childbirthMaxTimes'],
      ['hajj.calendarDays', 'hajjCalendarDays'],
      ['maternity.months', 'maternityMonths'],
      ['maternity.maxTimes', 'maternityMaxTimes'],
    ],
  },
];

const NOTICE_FIELDS = ['annualDaysBefore', 'casualDaysBefore', 'sickDaysAfter'] as const;

/** The company's own notice periods: no article and no legal limit, because they are not rules of the law. */
function NoticeNumber({
  form,
  name,
}: {
  form: SettingsForm;
  name: (typeof NOTICE_FIELDS)[number];
}) {
  const { t } = useTranslation('settings');
  const path = `leavePolicy.notice.${name}` as const;
  const { error } = form.getFieldState(path, form.formState);
  return (
    <Field
      label={t(`policy.notice.${name}`)}
      required
      help={t('policy.notice.help')}
      error={error && t('policy.notice.invalid', { max: MAX_NOTICE_DAYS })}
    >
      {(control) => (
        <Input
          type="number"
          dir="ltr"
          {...control}
          {...form.register(path, { valueAsNumber: true })}
        />
      )}
    </Field>
  );
}

function NoticePeriods({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-1 p-0 font-bold">{t('policy.notice.title')}</legend>
      <p className="m-0 text-body-sm text-ink-muted">{t('policy.notice.body')}</p>
      <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
        {NOTICE_FIELDS.map((name) => (
          <NoticeNumber key={name} form={form} name={name} />
        ))}
      </div>
    </fieldset>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

function PolicyNumber({
  form,
  path,
  label,
}: {
  form: SettingsForm;
  path: LeavePolicyField;
  label: FieldLabel;
}) {
  const { t } = useTranslation('settings');
  const rule = LEAVE_POLICY_RULES[path];
  const atMost = rule.generous === 'lower';
  const { error } = form.getFieldState(`leavePolicy.${path}`, form.formState);
  const limit = { value: rule.value, article: rule.article };
  const message =
    error &&
    (error.message === BELOW_LEGAL_MINIMUM
      ? t(atMost ? 'policy.aboveLegalLimit' : 'policy.belowLegalMinimum', limit)
      : t('policy.wholeNumber'));
  return (
    <Field
      label={t(`policy.fields.${label}`)}
      required
      help={`${t('policy.basis', { article: rule.article })} · ${t(atMost ? 'policy.legalLimit' : 'policy.legalMinimum', limit)}`}
      error={message}
    >
      {(control) => (
        <Input
          type="number"
          dir="ltr"
          {...control}
          {...form.register(`leavePolicy.${path}`, { valueAsNumber: true })}
        />
      )}
    </Field>
  );
}

function LeaveYearStart({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  const monthName = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    month: 'long',
    timeZone: 'UTC',
  });
  return (
    <Controller
      control={form.control}
      name="leavePolicy.leaveYearStartMonth"
      render={({ field }) => (
        <Field label={t('policy.fields.leaveYearStartMonth')} help={t('policy.leaveYearHelp')}>
          {(control) => (
            <Select
              {...control}
              name={field.name}
              value={String(field.value)}
              onValueChange={(value) => {
                field.onChange(Number(value));
              }}
              options={MONTHS.map((month) => ({
                value: String(month),
                label: monthName.format(new Date(Date.UTC(2026, month - 1, 1))),
              }))}
            />
          )}
        </Field>
      )}
    />
  );
}

export function LeavePoliciesCard({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  return (
    <SettingsCard title={t('leavePolicies')}>
      <Note tone="info" icon={Scale}>
        {t('policy.basedOn')}
      </Note>
      {GROUPS.map((group) => (
        <fieldset key={group.title} className="m-0 grid gap-3 border-0 p-0">
          <legend className="mb-1 p-0 font-bold">{t(`policy.groups.${group.title}`)}</legend>
          <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
            {group.fields.map(([path, label]) => (
              <PolicyNumber key={path} form={form} path={path} label={label} />
            ))}
            {group.title === 'settlement' ? <LeaveYearStart form={form} /> : null}
          </div>
        </fieldset>
      ))}
      <NoticePeriods form={form} />
    </SettingsCard>
  );
}
