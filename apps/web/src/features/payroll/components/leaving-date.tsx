// The person's last working day: they are paid up to it, and are in no later month.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { formatIsoDate } from '@/lib/calendar-format';
import { usePersonChange } from '../hooks/use-change';
import type { PersonPartProps } from './person-drawer';

export function LeavingDate({ person, canChange }: PersonPartProps) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const { change, pending } = usePersonChange(person.id);
  const saved = person.leftOn ?? '';
  const [leftOn, setLeftOn] = useState(saved);
  const save = (next: string | null) => {
    change({ action: 'leavingDate', body: { leftOn: next } });
  };
  return (
    <section className="grid gap-3">
      <h3 className="m-0 text-card-title">{t('employment')}</h3>
      <p className="m-0 text-body-sm">
        {t('joinedOn', { date: formatIsoDate(person.joinedOn, locale) })}
        {saved ? ` · ${t('leftOn', { date: formatIsoDate(saved, locale) })}` : ''}
      </p>
      {canChange ? (
        <div className="grid gap-3 rounded-lg bg-muted p-3">
          <Field label={t('lastWorkingDay')} help={t('lastWorkingDayHelp')}>
            {(control) => (
              <DateInput
                {...control}
                label={t('lastWorkingDay')}
                value={leftOn}
                min={person.joinedOn}
                onChange={setLeftOn}
              />
            )}
          </Field>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={pending || !leftOn || leftOn === saved}
              onClick={() => {
                save(leftOn);
              }}
            >
              {t('save')}
            </Button>
            {saved ? (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  save(null);
                }}
              >
                {t('stillEmployed')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
