// Monthly allowances and deductions: each has a name, an amount and a first day, and is paid until it is ended.
import {
  PAY_ITEM_KINDS,
  PAY_ITEM_NAME_MAX_LENGTH,
  parsePounds,
  type PayItemKind,
} from '@hrflow/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LinkButton } from '@/components/ui/link-button';
import { Select } from '@/components/ui/select';
import { formatIsoDate } from '@/lib/calendar-format';
import { usePersonChange } from '../hooks/use-change';
import { Money, MoneyField } from './money';
import type { PersonPartProps } from './person-drawer';

type Item = PersonPartProps['person']['items'][number];

function EndItem({ person, item, onDone }: { onDone: () => void; item: Item } & PersonPartProps) {
  const { t } = useTranslation(['payroll', 'common']);
  const { change, pending } = usePersonChange(person.id);
  const [endsOn, setEndsOn] = useState('');
  return (
    <div className="flex flex-wrap items-end gap-2 pb-2">
      <Field label={t('lastDay')} className="min-w-50 flex-1">
        {(control) => (
          <DateInput
            {...control}
            label={t('lastDay')}
            value={endsOn}
            min={item.startsOn}
            onChange={setEndsOn}
          />
        )}
      </Field>
      <Button
        variant="outline"
        disabled={pending || !endsOn}
        onClick={() => {
          change({ action: 'endItem', id: item.id, body: { endsOn } }, onDone);
        }}
      >
        {t('endItem')}
      </Button>
      <Button variant="ghost" onClick={onDone}>
        {t('common:cancel')}
      </Button>
    </div>
  );
}

function ItemRow({ item, ...props }: { item: Item } & PersonPartProps) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const [ending, setEnding] = useState(false);
  const { change, pending } = usePersonChange(props.person.id);
  const from = formatIsoDate(item.startsOn, locale);
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="grid min-w-0 text-body-sm">
          <span className="font-semibold wrap-anywhere">
            {t(`itemKind.${item.kind}`)}: <bdi>{item.name}</bdi>
          </span>
          <small className="text-caption text-ink-muted">
            <Money piasters={item.amountPiasters} /> ·{' '}
            {item.endsOn
              ? t('fromTo', { from, to: formatIsoDate(item.endsOn, locale) })
              : t('fromDate', { from })}
          </small>
        </span>
        {props.canChange ? (
          <span className="flex gap-3">
            {item.endsOn ? null : (
              <LinkButton
                onClick={() => {
                  setEnding(true);
                }}
              >
                {t('endItem')}
              </LinkButton>
            )}
            {item.removable ? (
              <LinkButton
                disabled={pending}
                onClick={() => {
                  change({ action: 'removeItem', id: item.id });
                }}
              >
                {t('remove')}
              </LinkButton>
            ) : null}
          </span>
        ) : null}
      </div>
      {ending ? (
        <EndItem
          {...props}
          item={item}
          onDone={() => {
            setEnding(false);
          }}
        />
      ) : null}
    </li>
  );
}

const EMPTY = { kind: 'allowance' as PayItemKind, name: '', amount: '', startsOn: '' };

function useItemForm(personId: string) {
  const { change, pending } = usePersonChange(personId);
  const [values, setValues] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const amountPiasters = parsePounds(values.amount);
  const name = values.name.trim();
  return {
    values,
    pending,
    problems: tried && { name: !name, amount: !amountPiasters, startsOn: !values.startsOn },
    set: (next: Partial<typeof EMPTY>) => {
      setValues((current) => ({ ...current, ...next }));
    },
    submit: () => {
      setTried(true);
      if (!name || !amountPiasters || !values.startsOn) return;
      const { kind, startsOn } = values;
      change({ action: 'addItem', body: { kind, name, amountPiasters, startsOn } }, () => {
        setValues(EMPTY);
        setTried(false);
      });
    },
  };
}

type ItemFormState = ReturnType<typeof useItemForm>;

function ItemFields({ form, openFrom }: { form: ItemFormState; openFrom: string | null }) {
  const { t } = useTranslation('payroll');
  const { values, problems, set } = form;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(11.5rem,50%-0.375rem)),1fr))] gap-3">
      <Field label={t('kind')} required>
        {(control) => (
          <Select
            {...control}
            value={values.kind}
            onValueChange={(kind) => {
              set({ kind: kind as PayItemKind });
            }}
            options={PAY_ITEM_KINDS.map((kind) => ({ value: kind, label: t(`itemKind.${kind}`) }))}
          />
        )}
      </Field>
      <Field
        label={t('itemName')}
        required
        error={problems && problems.name ? t('nameRequired') : undefined}
      >
        {(control) => (
          <Input
            {...control}
            value={values.name}
            maxLength={PAY_ITEM_NAME_MAX_LENGTH}
            placeholder={t('itemNamePlaceholder')}
            onChange={(event) => {
              set({ name: event.target.value });
            }}
          />
        )}
      </Field>
      <MoneyField
        label={t('monthlyAmount')}
        required
        value={values.amount}
        onChange={(amount) => {
          set({ amount });
        }}
        error={problems && problems.amount ? t('amountInvalid') : undefined}
      />
      <Field
        label={t('startsOn')}
        required
        error={problems && problems.startsOn ? t('dateRequired') : undefined}
      >
        {(control) => (
          <DateInput
            {...control}
            label={t('startsOn')}
            value={values.startsOn}
            min={openFrom ?? undefined}
            onChange={(startsOn) => {
              set({ startsOn });
            }}
          />
        )}
      </Field>
    </div>
  );
}

export function PayItems(props: PersonPartProps) {
  const { t } = useTranslation('payroll');
  const { person, canChange } = props;
  const form = useItemForm(person.id);
  return (
    <section className="grid gap-3">
      <h3 className="m-0 text-card-title">{t('monthlyItems')}</h3>
      {person.items.length > 0 ? (
        <ul className="m-0 list-none divide-y divide-border p-0">
          {person.items.map((item) => (
            <ItemRow key={item.id} item={item} {...props} />
          ))}
        </ul>
      ) : (
        <p className="m-0 text-body-sm text-ink-muted">{t('noItems')}</p>
      )}
      {canChange ? (
        <form
          noValidate
          className="grid gap-3 rounded-lg bg-muted p-3"
          onSubmit={(event) => {
            event.preventDefault();
            form.submit();
          }}
        >
          <ItemFields form={form} openFrom={person.openFrom} />
          <Button
            type="submit"
            variant="outline"
            className="justify-self-start"
            disabled={form.pending}
          >
            {t('addItem')}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
