// Company settings › Holidays (co.set): the calendar of one year, with the next and previous year a click away.
// "Add Egypt's official holidays" adds only the seven with a fixed date; the notice says which ones change every
// year and must be entered from the announcement. Each holiday is edited in place or deleted; new ones are added
// below, one day or a few in a row, or imported from a CSV file. Changes are saved at once.
import { OFFICIAL_HOLIDAYS_BASIS, type Holiday } from '@hrflow/shared';
import { ChevronLeft, ChevronRight, Flag, Landmark, Pencil, Scale, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Note } from '@/components/ui/note';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { SettingsCard } from '@/features/settings/components/settings-card';
import { formatIsoDate, weekdayName } from '@/lib/calendar-format';
import { errorKey } from '@/lib/known-error';
import {
  useAddHoliday,
  useAddOfficialHolidays,
  useDeleteHoliday,
  useEditHoliday,
  useHolidays,
} from '../api/holidays-api';
import { HolidayFields, type HolidayDraft } from './holiday-fields';
import { HolidayImport } from './holiday-import';

function useFailure() {
  const { t } = useTranslation('errors');
  return (error: unknown) => notify.danger(t(errorKey(error)));
}

function YearSwitch({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  const { t } = useTranslation('settings');
  return (
    <div className="flex items-center gap-1">
      <IconButton
        label={t('holidays.previousYear')}
        onClick={() => {
          onChange(year - 1);
        }}
      >
        <Icon icon={ChevronLeft} directional />
      </IconButton>
      <b aria-live="polite" className="min-w-12 text-center tabular-nums">
        {year}
      </b>
      <IconButton
        label={t('holidays.nextYear')}
        onClick={() => {
          onChange(year + 1);
        }}
      >
        <Icon icon={ChevronRight} directional />
      </IconButton>
    </div>
  );
}

function OfficialButton({ year }: { year: number }) {
  const { t } = useTranslation('settings');
  const add = useAddOfficialHolidays();
  const failed = useFailure();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={add.isPending}
      onClick={() => {
        add.mutate(year, {
          onSuccess: (result) =>
            notify.success(t('holidaysAdded', { count: result.added, skipped: result.skipped })),
          onError: failed,
        });
      }}
    >
      <Icon icon={Landmark} />
      {t('holidays.addOfficial', { year })}
    </Button>
  );
}

function DeleteHoliday({ holiday, name }: { holiday: Holiday; name: string }) {
  const { t } = useTranslation('settings');
  const [open, setOpen] = useState(false);
  const remove = useDeleteHoliday();
  const failed = useFailure();
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label={t('holidays.delete', { name })}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Trash2 aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        icon={Trash2}
        title={t('holidays.deleteTitle', { name })}
        description={t('holidays.deleteBody')}
        cancelLabel={t('holidays.cancel')}
        confirmLabel={t('holidays.deleteAction')}
        confirmVariant="destructive"
        onConfirm={() => {
          remove.mutate(holiday.id, {
            onSuccess: () => notify.success(t('holidays.deleted')),
            onError: failed,
          });
        }}
      />
    </>
  );
}

function EditHoliday({ holiday, onDone }: { holiday: Holiday; onDone: () => void }) {
  const { t } = useTranslation('settings');
  const edit = useEditHoliday();
  const failed = useFailure();
  const initial = {
    from: holiday.date,
    to: '',
    nameAr: holiday.name.ar,
    nameEn: holiday.name.en,
    kind: holiday.kind,
  };
  return (
    <li className="py-3">
      <HolidayFields
        initial={initial}
        range={false}
        saveLabel={t('holidays.save')}
        pending={edit.isPending}
        onCancel={onDone}
        onSave={(draft) => {
          const { from: date, nameAr, nameEn, kind } = draft;
          const body = { id: holiday.id, date, nameAr, nameEn, kind };
          edit.mutate(body, {
            onSuccess: () => {
              notify.success(t('holidays.saved'));
              onDone();
            },
            onError: failed,
          });
        }}
      />
    </li>
  );
}

function HolidayText({ holiday }: { holiday: Holiday }) {
  const { locale } = useLocale();
  return (
    <>
      <span className="grid w-28 flex-none text-body-sm tabular-nums max-phone:w-22">
        <b className="font-semibold">{formatIsoDate(holiday.date, locale, true)}</b>
        <small className="text-caption text-ink-muted">{weekdayName(holiday.date, locale)}</small>
      </span>
      <span className="grid min-w-0 flex-1">
        <b className="truncate text-ui font-medium">{holiday.name[locale]}</b>
        <small className="truncate text-caption text-ink-muted">
          {locale === 'ar' ? holiday.name.en : holiday.name.ar}
        </small>
      </span>
    </>
  );
}

function HolidayItem({ holiday }: { holiday: Holiday }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  const [editing, setEditing] = useState(false);
  const name = holiday.name[locale];
  if (editing)
    return (
      <EditHoliday
        holiday={holiday}
        onDone={() => {
          setEditing(false);
        }}
      />
    );
  return (
    <li className="flex items-center gap-3 py-2.5">
      <HolidayText holiday={holiday} />
      <Badge tone={holiday.kind === 'official' ? 'info' : 'neutral'} className="max-phone:hidden">
        {t(`holidays.kinds.${holiday.kind}`)}
      </Badge>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label={t('holidays.edit', { name })}
        onClick={() => {
          setEditing(true);
        }}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <DeleteHoliday holiday={holiday} name={name} />
    </li>
  );
}

function HolidayList({ year }: { year: number }) {
  const { t } = useTranslation('settings');
  const query = useHolidays(year);
  if (query.isPending) return <Skeleton className="h-24 w-full rounded-md" />;
  if (query.isError)
    return (
      <p role="alert" className="m-0 text-body-sm text-danger">
        {t('holidays.loadError')}
      </p>
    );
  if (query.data.items.length === 0)
    return <p className="m-0 text-body-sm text-ink-muted">{t('holidays.empty', { year })}</p>;
  return (
    <ul
      aria-label={t('holidays.listLabel', { year })}
      className="m-0 list-none divide-y divide-border p-0"
    >
      {query.data.items.map((holiday) => (
        <HolidayItem key={holiday.id} holiday={holiday} />
      ))}
    </ul>
  );
}

function AddHoliday({ year }: { year: number }) {
  const { t } = useTranslation('settings');
  const add = useAddHoliday();
  const failed = useFailure();
  // A new key empties the fields after each holiday added.
  const [round, setRound] = useState(0);
  const initial: HolidayDraft = { from: '', to: '', nameAr: '', nameEn: '', kind: 'official' };
  return (
    <section aria-labelledby="add-holiday-title" className="grid gap-3 border-t border-border pt-4">
      <h3 id="add-holiday-title" className="m-0 text-ui font-semibold">
        {t('holidays.addTitle', { year })}
      </h3>
      <HolidayFields
        key={round}
        initial={initial}
        range
        saveLabel={t('holidays.add')}
        pending={add.isPending}
        onSave={(draft) => {
          add.mutate(
            { ...draft, to: draft.to || undefined },
            {
              onSuccess: (created) => {
                notify.success(t('holidaysCreated', { count: created.length }));
                setRound((now) => now + 1);
              },
              onError: failed,
            },
          );
        }}
      />
    </section>
  );
}

export function HolidaysCard({ initialYear }: { initialYear: number }) {
  const { t } = useTranslation('settings');
  const [year, setYear] = useState(initialYear);
  return (
    <SettingsCard title={t('holidays.title')}>
      <p className="m-0 text-body-sm text-ink-muted">{t('holidays.help')}</p>
      <Note tone="info" icon={Scale}>
        {t('holidays.basis', OFFICIAL_HOLIDAYS_BASIS)}
      </Note>
      <Note tone="warning" icon={Flag}>
        {t('holidays.moveable')}
      </Note>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <YearSwitch year={year} onChange={setYear} />
        <OfficialButton year={year} />
      </div>
      <HolidayList year={year} />
      <AddHoliday year={year} />
      <HolidayImport />
    </SettingsCard>
  );
}
