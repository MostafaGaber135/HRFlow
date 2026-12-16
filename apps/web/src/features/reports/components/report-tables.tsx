// The table view of both charts: the same numbers as text, newest day first.
import type { AttendanceReport } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import {
  Table,
  TableCell,
  TableHead,
  TableRow,
  TableWrap,
  TABLE_EDGE_INSET,
} from '@/components/ui/table';
import { formatIsoDate } from '@/lib/calendar-format';

interface FiguresTableProps {
  heads: readonly [string, string];
  rows: readonly { key: string; label: string; value: string }[];
  className?: string;
}

function FiguresTable({ heads, rows, className = '' }: FiguresTableProps) {
  return (
    <TableWrap className={`${TABLE_EDGE_INSET} ${className}`}>
      <Table>
        <thead>
          <TableRow>
            {heads.map((head) => (
              <TableHead key={head}>{head}</TableHead>
            ))}
          </TableRow>
        </thead>
        <tbody>
          {rows.map(({ key, label, value }) => (
            <TableRow key={key}>
              <TableCell>{label}</TableCell>
              <TableCell>{value}</TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

export function TrendTable({ trend }: { trend: AttendanceReport['trend'] }) {
  const { t } = useTranslation('reports');
  const { locale } = useLocale();
  return (
    <FiguresTable
      className="max-h-75"
      heads={[t('date'), t('rate')]}
      rows={[...trend].reverse().map(({ date, rate }) => ({
        key: date,
        label: formatIsoDate(date, locale),
        value: `${String(rate)}%`,
      }))}
    />
  );
}

export function LateTable({ rows }: { rows: AttendanceReport['lateByDepartment'] }) {
  const { t } = useTranslation('reports');
  const { locale } = useLocale();
  return (
    <FiguresTable
      heads={[t('department'), t('lateCount')]}
      rows={rows.map(({ department, count }) => ({
        key: department?.id ?? 'none',
        label: department?.name[locale] ?? t('noDepartment'),
        value: String(count),
      }))}
    />
  );
}
