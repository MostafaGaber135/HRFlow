// What only an admin changes, shown as plain facts.
import type { Profile } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { SettingsCard } from '@/features/settings/components/settings-card';
import { isolateNumbers, Ltr } from '@/lib/bidi';
import { formatIsoDate } from '@/lib/calendar-format';

export function EmploymentCard({ employment }: { employment: Profile['employment'] }) {
  const { t } = useTranslation(['profile', 'common']);
  const { locale } = useLocale();
  const facts = [
    { label: t('employeeId'), value: <Ltr>{employment.employeeNumber}</Ltr> },
    { label: t('jobTitle'), value: employment.jobTitle },
    { label: t('department'), value: employment.department?.[locale] ?? t('common:noDepartment') },
    { label: t('role'), value: employment.role[locale] },
    { label: t('manager'), value: employment.manager?.[locale] },
    { label: t('hireDate'), value: isolateNumbers(formatIsoDate(employment.joinedOn, locale)) },
  ];
  return (
    <SettingsCard title={t('employment')}>
      <dl className="m-0 grid grid-cols-3 gap-4 max-phone:grid-cols-2">
        {facts.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-caption font-normal text-ink-muted">{label}</dt>
            <dd className="m-0 text-ui font-medium wrap-anywhere">{value ?? t('notSet')}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-caption font-normal text-ink-muted">{t('employmentHelp')}</p>
    </SettingsCard>
  );
}
