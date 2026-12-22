// The entries of the activity log: when, who, what happened, to whom or what, and which details changed (their
// names only). Rows become cards on phones.
import type { AuditEntry } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import {
  ResponsiveTable,
  TABLE_EDGE_INSET,
  TableCell,
  TableHead,
  TableRow,
  TableSkeletonRow,
  TableWrap,
} from '@/components/ui/table';
import { isolateLtr } from '@/lib/bidi';
import { formatDate, formatTime } from '@/lib/format';

const COLUMNS = ['when', 'who', 'what', 'about', 'changed'] as const;
const SKELETON = ['w-30', 'w-25', 'w-35', 'w-25', 'w-20'].map((barClassName) => ({ barClassName }));
const SKELETON_ROWS = 8;
const NOTHING = '—';

function useSubjectText() {
  const { locale } = useLocale();
  return ({ subject }: AuditEntry): string => {
    const parts = [subject?.code && isolateLtr(subject.code), subject?.name?.[locale]];
    return parts.filter(Boolean).join(' · ') || NOTHING;
  };
}

function useChangedText() {
  const { t } = useTranslation('audit');
  const { locale } = useLocale();
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  return ({ changed }: AuditEntry): string =>
    changed.length > 0 ? list.format(changed.map((field) => t(`fields.${field}`))) : NOTHING;
}

function EntryRow({ entry }: { entry: AuditEntry }) {
  const { t } = useTranslation('audit');
  const { locale } = useLocale();
  const subjectText = useSubjectText();
  const changedText = useChangedText();
  const at = new Date(entry.at);
  return (
    <TableRow>
      <TableCell card="wide" label={t('columns.when')} className="whitespace-nowrap tabular-nums">
        <time dateTime={entry.at}>
          {formatDate(at, locale)}
          <span className="text-ink-muted"> · {formatTime(at, locale)}</span>
        </time>
      </TableCell>
      <TableCell label={t('columns.who')}>{entry.actor?.name[locale] ?? t('system')}</TableCell>
      <TableCell card="title" label={t('columns.what')} className="font-semibold">
        {t(`actions.${entry.action}`)}
      </TableCell>
      <TableCell label={t('columns.about')}>{subjectText(entry)}</TableCell>
      <TableCell card="wide" label={t('columns.changed')} className="text-ink-muted">
        {changedText(entry)}
      </TableCell>
    </TableRow>
  );
}

/** Without `entries` it shows loading rows. */
export function AuditTable({ entries }: { entries?: readonly AuditEntry[] }) {
  const { t } = useTranslation('audit');
  return (
    <TableWrap className={TABLE_EDGE_INSET} aria-busy={!entries}>
      <ResponsiveTable>
        <thead>
          <TableRow>
            {COLUMNS.map((column) => (
              <TableHead key={column}>{t(`columns.${column}`)}</TableHead>
            ))}
          </TableRow>
        </thead>
        <tbody>
          {entries
            ? entries.map((entry) => <EntryRow key={entry.id} entry={entry} />)
            : Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <TableSkeletonRow key={index} columns={SKELETON} />
              ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}
