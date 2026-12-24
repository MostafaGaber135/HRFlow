// The base salary: what applies from which day, newest first, and the form for a new amount. A change adds a row; the
// old ones stay.
import { parsePounds } from '@hrflow/shared';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { formatIsoDate } from '@/lib/calendar-format';
import { usePersonChange } from '../hooks/use-change';
import { Money, MoneyField } from './money';
import type { PersonPartProps } from './person-drawer';

function SalaryRows({ person, canChange }: PersonPartProps) {
  const { t } = useTranslation(['payroll', 'common']);
  const { locale } = useLocale();
  const { change, pending } = usePersonChange(person.id);
  if (person.salaries.length === 0)
    return <p className="m-0 text-body-sm text-ink-muted">{t('noSalaryYet')}</p>;
  return (
    <ul className="m-0 list-none divide-y divide-border p-0">
      {person.salaries.map((salary) => (
        <li key={salary.id} className="flex items-center justify-between gap-3 py-2">
          <span className="grid text-body-sm">
            <Money piasters={salary.amountPiasters} className="font-semibold" />
            <small className="text-caption text-ink-muted">
              {t('startsOnBy', {
                date: formatIsoDate(salary.startsOn, locale),
                name: salary.by[locale],
              })}
            </small>
          </span>
          {canChange && salary.removable ? (
            <IconButton
              label={t('removeFrom', { date: formatIsoDate(salary.startsOn, locale) })}
              disabled={pending}
              onClick={() => {
                change({ action: 'removeSalary', id: salary.id });
              }}
            >
              <Icon icon={Trash2} />
            </IconButton>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function SalaryForm({ person }: PersonPartProps) {
  const { t } = useTranslation('payroll');
  const { change, pending } = usePersonChange(person.id);
  const [amount, setAmount] = useState('');
  const [startsOn, setStartsOn] = useState(person.salaries.length ? '' : person.joinedOn);
  const [tried, setTried] = useState(false);
  const piasters = parsePounds(amount);
  const submit = () => {
    setTried(true);
    if (!piasters || !startsOn) return;
    change({ action: 'addSalary', body: { amountPiasters: piasters, startsOn } }, () => {
      setAmount('');
      setStartsOn('');
      setTried(false);
    });
  };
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
        <MoneyField
          label={t('newSalary')}
          required
          value={amount}
          onChange={setAmount}
          error={tried && !piasters ? t('amountInvalid') : undefined}
        />
        <Field
          label={t('startsOn')}
          required
          error={tried && !startsOn ? t('dateRequired') : undefined}
        >
          {(control) => (
            <DateInput
              {...control}
              label={t('startsOn')}
              value={startsOn}
              min={person.openFrom ?? undefined}
              onChange={setStartsOn}
            />
          )}
        </Field>
      </div>
      <Button type="submit" variant="outline" className="justify-self-start" disabled={pending}>
        {t('addSalary')}
      </Button>
    </form>
  );
}

export function SalaryHistory(props: PersonPartProps) {
  const { t } = useTranslation('payroll');
  return (
    <section className="grid gap-3">
      <h3 className="m-0 text-card-title">{t('baseSalary')}</h3>
      <SalaryRows {...props} />
      {props.canChange ? <SalaryForm {...props} /> : null}
    </section>
  );
}
