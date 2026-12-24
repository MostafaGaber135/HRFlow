// "Import from a CSV file": the file is read and checked in the browser (date,name_ar,name_en per line), every bad
// line is listed by number, days already in the calendar are counted apart, and only the good rows are sent.
import { parseHolidayCsv, type HolidayCsvResult } from '@hrflow/shared';
import { FileUp, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Note } from '@/components/ui/note';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import { useHolidayNames, useImportHolidays } from '../api/holidays-api';

/** Long files list only their first problems; the rest are counted. */
const SHOWN_ERRORS = 5;

function Problems({ errors }: Pick<HolidayCsvResult, 'errors'>) {
  const { t } = useTranslation('settings');
  if (errors.length === 0) return null;
  return (
    <Note tone="warning" icon={TriangleAlert}>
      <span className="grid gap-1">
        <b>{t('holidayCsvProblems', { count: errors.length })}</b>
        <ul className="m-0 list-none p-0">
          {errors.slice(0, SHOWN_ERRORS).map((error) => (
            <li key={error.line}>
              {t('holidays.csvLine', { line: error.line })}: {t(`holidays.csvErrors.${error.code}`)}
            </li>
          ))}
        </ul>
      </span>
    </Note>
  );
}

function CsvFile({ id, onRead }: { id: string; onRead: (result: HolidayCsvResult) => void }) {
  const { t } = useTranslation('settings');
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {t('holidays.importFile')}
      </label>
      <input
        id={id}
        type="file"
        accept=".csv,text/csv"
        className="w-full min-w-0 text-body-sm coarse:min-h-11 coarse:file:min-h-11 file:me-3 file:cursor-pointer file:rounded-md file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-ink"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          void file.text().then((text) => {
            onRead(parseHolidayCsv(text));
          });
        }}
      />
    </>
  );
}

function ReadyRow({
  count,
  skipped,
  pending,
  onSend,
}: {
  count: number;
  /** Rows whose day already has a holiday: the server leaves those as they are. */
  skipped: number;
  pending: boolean;
  onSend: () => void;
}) {
  const { t } = useTranslation('settings');
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="text-body-sm text-ink-muted">
        {t('holidayCsvReady', { count })}
        {skipped ? ` · ${t('holidayCsvExisting', { count: skipped })}` : ''}
      </span>
      <Button type="button" variant="outline" disabled={count === 0 || pending} onClick={onSend}>
        <Icon icon={FileUp} />
        {t('holidays.importAction')}
      </Button>
    </div>
  );
}

/** The file's good rows, and how many of their days are in the calendar already. */
function useRows(parsed: HolidayCsvResult | null) {
  const rows = parsed?.rows ?? [];
  const calendar = useHolidayNames(rows.map((row) => Number(row.date.slice(0, 4))));
  return { rows, skipped: rows.filter((row) => calendar.has(row.date)).length };
}

export function HolidayImport() {
  const { t } = useTranslation('settings');
  const errorText = useErrorText();
  const inputId = useId();
  const [parsed, setParsed] = useState<HolidayCsvResult | null>(null);
  const importRows = useImportHolidays();
  const { rows, skipped } = useRows(parsed);
  const send = () => {
    if (rows.length === 0) return;
    importRows.mutate(rows, {
      onSuccess: (result) => {
        notify.success(t('holidaysAdded', { count: result.added, skipped: result.skipped }));
        setParsed(null);
      },
      onError: (error) => notify.danger(errorText(error)),
    });
  };
  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="grid gap-3 border-t border-border pt-4"
    >
      <h3 id={`${inputId}-title`} className="m-0 text-ui font-semibold">
        {t('holidays.importTitle')}
      </h3>
      <p className="m-0 text-body-sm text-ink-muted">{t('holidays.importHelp')}</p>
      <CsvFile id={inputId} onRead={setParsed} />
      {parsed ? <Problems errors={parsed.errors} /> : null}
      {parsed ? (
        <ReadyRow
          count={rows.length - skipped}
          skipped={skipped}
          pending={importRows.isPending}
          onSend={send}
        />
      ) : null}
    </section>
  );
}
