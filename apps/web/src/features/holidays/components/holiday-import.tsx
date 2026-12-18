// "Import from a CSV file": the file is read and checked in the browser (date,name_ar,name_en per line), every bad
// line is listed by number, and only the good rows are sent. Days already in the calendar are skipped by the server.
import { parseHolidayCsv, type HolidayCsvResult } from '@hrflow/shared';
import { FileUp, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Note } from '@/components/ui/note';
import { notify } from '@/components/ui/toast';
import { errorKey } from '@/lib/known-error';
import { useImportHolidays } from '../api/holidays-api';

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
        className="text-body-sm file:me-3 file:cursor-pointer file:rounded-md file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-ink"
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
  pending,
  onSend,
}: {
  count: number;
  pending: boolean;
  onSend: () => void;
}) {
  const { t } = useTranslation('settings');
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="text-body-sm text-ink-muted">{t('holidayCsvReady', { count })}</span>
      <Button type="button" variant="outline" disabled={count === 0 || pending} onClick={onSend}>
        <Icon icon={FileUp} />
        {t('holidays.importAction')}
      </Button>
    </div>
  );
}

export function HolidayImport() {
  const { t } = useTranslation('settings');
  const { t: tErrors } = useTranslation('errors');
  const inputId = useId();
  const [parsed, setParsed] = useState<HolidayCsvResult | null>(null);
  const importRows = useImportHolidays();
  const send = () => {
    if (!parsed || parsed.rows.length === 0) return;
    importRows.mutate(parsed.rows, {
      onSuccess: (result) => {
        notify.success(t('holidaysAdded', { count: result.added, skipped: result.skipped }));
        setParsed(null);
      },
      onError: (error) => notify.danger(tErrors(errorKey(error))),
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
        <ReadyRow count={parsed.rows.length} pending={importRows.isPending} onSend={send} />
      ) : null}
    </section>
  );
}
