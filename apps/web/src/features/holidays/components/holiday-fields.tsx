// The fields of one holiday, for adding and for editing in place: the date (and, when adding, an optional last day
// for a holiday of a few days such as an Eid), the Arabic and English names, and whether it is official.
import { HOLIDAY_KINDS, holidayInputSchema, type HolidayKind, type IsoDate } from '@hrflow/shared';
import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { useShownNames } from '@/features/demo/use-shown-names';
import { RequiredLegend } from '@/components/ui/required-legend';
import { Select } from '@/components/ui/select';
import { useUnsavedChanges } from '@/features/unsaved-changes/use-unsaved-changes';

export interface HolidayDraft {
  from: IsoDate;
  /** '' for one day. */
  to: IsoDate;
  nameAr: string;
  nameEn: string;
  kind: HolidayKind;
}

type Problem = 'date' | 'to' | 'tooLong' | 'nameAr';

interface HolidayFieldsProps {
  initial: HolidayDraft;
  /** Editing changes one day; adding may cover a few in a row. */
  range: boolean;
  saveLabel: string;
  pending: boolean;
  onSave: (draft: HolidayDraft) => void;
  onCancel?: () => void;
}

/** The first thing to fix, checked with the same schema the server uses. */
function problemOf(draft: HolidayDraft): Problem | null {
  if (!draft.from) return 'date';
  const parsed = holidayInputSchema.safeParse({ ...draft, to: draft.to || undefined });
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  if (issue?.path[0] === 'nameAr') return 'nameAr';
  if (issue?.message === 'too_long') return 'tooLong';
  return issue?.path[0] === 'to' ? 'to' : 'date';
}

interface PartProps {
  draft: HolidayDraft;
  problem: Problem | null;
  set: (change: Partial<HolidayDraft>) => void;
}

function FromField({ draft, problem, set, range }: PartProps & { range: boolean }) {
  const { t } = useTranslation('settings');
  const label = range ? t('holidays.from') : t('holidays.date');
  return (
    <Field
      label={label}
      required
      error={problem === 'date' ? t('holidays.errors.date') : undefined}
    >
      {(control) => (
        <DateInput
          {...control}
          label={label}
          value={draft.from}
          onChange={(from) => {
            set({ from });
          }}
        />
      )}
    </Field>
  );
}

function ToField({ draft, problem, set }: PartProps) {
  const { t } = useTranslation('settings');
  const error =
    problem === 'to' || problem === 'tooLong' ? t(`holidays.errors.${problem}`) : undefined;
  return (
    <Field label={t('holidays.to')} help={t('holidays.toHelp')} error={error}>
      {(control) => (
        <DateInput
          {...control}
          label={t('holidays.to')}
          value={draft.to}
          onChange={(to) => {
            set({ to });
          }}
        />
      )}
    </Field>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  dir: 'rtl' | 'ltr';
  required?: boolean;
  help?: string;
  error?: string;
  onChange: (value: string) => void;
}

function TextField({ label, value, dir, required, help, error, onChange }: TextFieldProps) {
  return (
    <Field label={label} required={required} help={help} error={error}>
      {(control) => (
        <Input
          {...control}
          dir={dir}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
  );
}

function NameFields({ draft, problem, set }: PartProps) {
  const { t } = useTranslation('settings');
  const shown = useShownNames();
  const nameProblem = problem === 'nameAr' ? t('holidays.errors.nameAr') : undefined;
  return (
    <>
      {shown.ar ? (
        <TextField
          label={t('holidays.nameAr')}
          required
          dir="rtl"
          value={draft.nameAr}
          error={nameProblem}
          onChange={(nameAr) => {
            set({ nameAr });
          }}
        />
      ) : null}
      {shown.en ? (
        <TextField
          label={t('holidays.nameEn')}
          required={!shown.ar}
          dir="ltr"
          value={draft.nameEn}
          help={shown.ar ? t('holidays.nameEnHelp') : undefined}
          error={shown.ar ? undefined : nameProblem}
          onChange={(nameEn) => {
            // In the English demo the required Arabic name has no field of its own.
            set(shown.ar ? { nameEn } : { nameEn, nameAr: nameEn });
          }}
        />
      ) : null}
    </>
  );
}

function KindField({
  value,
  onChange,
}: {
  value: HolidayKind;
  onChange: (kind: HolidayKind) => void;
}) {
  const { t } = useTranslation('settings');
  return (
    <Field label={t('holidays.kind')}>
      {(control) => (
        <Select
          {...control}
          value={value}
          onValueChange={(kind) => {
            onChange(kind as HolidayKind);
          }}
          options={HOLIDAY_KINDS.map((kind) => ({
            value: kind,
            label: t(`holidays.kinds.${kind}`),
          }))}
        />
      )}
    </Field>
  );
}

function Actions({ onCancel, pending, saveLabel }: HolidayFieldsProps) {
  const { t } = useTranslation('settings');
  return (
    <div className="col-span-full flex flex-wrap justify-end gap-2">
      {onCancel ? (
        <Button type="button" variant="ghost" onClick={onCancel}>
          <Icon icon={X} />
          {t('holidays.cancel')}
        </Button>
      ) : null}
      <Button type="submit" variant="outline" disabled={pending}>
        <Icon icon={Check} />
        {saveLabel}
      </Button>
    </div>
  );
}

const isChanged = (draft: HolidayDraft, initial: HolidayDraft) =>
  (Object.keys(initial) as (keyof HolidayDraft)[]).some((key) => draft[key] !== initial[key]);

export function HolidayFields(props: HolidayFieldsProps) {
  const [draft, setDraft] = useState(props.initial);
  const [tried, setTried] = useState(false);
  const problem = tried ? problemOf(draft) : null;
  useUnsavedChanges(isChanged(draft, props.initial));
  const set = (change: Partial<HolidayDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
  };
  return (
    <form
      noValidate
      className="grid grid-cols-2 items-start gap-3 max-phone:grid-cols-1"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!problemOf(draft)) props.onSave(draft);
      }}
    >
      <RequiredLegend className="col-span-full" />
      <FromField draft={draft} range={props.range} problem={problem} set={set} />
      {props.range ? <ToField draft={draft} problem={problem} set={set} /> : null}
      <NameFields draft={draft} problem={problem} set={set} />
      <KindField
        value={draft.kind}
        onChange={(kind) => {
          set({ kind });
        }}
      />
      <Actions {...props} />
    </form>
  );
}
