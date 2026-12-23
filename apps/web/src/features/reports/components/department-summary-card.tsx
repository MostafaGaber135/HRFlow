// Department summary of the attendance report: how many people, their attendance rate, late arrivals and days on leave,
// one row per department the viewer may see (a manager: the departments of their direct reports).
import type { AttendanceReport } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ResponsiveTable,
  TableCell,
  TableHead,
  TableRow,
  TableWrap,
  TABLE_EDGE_INSET,
} from '@/components/ui/table';

const NO_VALUE = '—';

export function DepartmentSummaryCard({ rows }: { rows: AttendanceReport['departmentSummary'] }) {
  const { t } = useTranslation('reports');
  const { locale } = useLocale();
  const heads = [t('department'), t('headcount'), t('rate'), t('lateCount'), t('leaveDays')];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('summaryTitle')}</CardTitle>
        <span className="text-caption font-normal text-ink-muted">{t('workingDaysOnly')}</span>
      </CardHeader>
      <TableWrap className={TABLE_EDGE_INSET}>
        <ResponsiveTable>
          <thead>
            <TableRow>
              {heads.map((head) => (
                <TableHead key={head}>{head}</TableHead>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {rows.map(({ department, people, attendanceRate, lateArrivals, leaveDays }) => (
              <TableRow key={department?.id ?? 'none'}>
                <TableCell card="title">
                  <b>{department?.name[locale] ?? t('noDepartment')}</b>
                </TableCell>
                <TableCell label={t('headcount')}>{people}</TableCell>
                <TableCell label={t('rate')}>
                  {attendanceRate === null ? NO_VALUE : `${String(attendanceRate)}%`}
                </TableCell>
                <TableCell label={t('lateCount')}>{lateArrivals}</TableCell>
                <TableCell label={t('leaveDays')}>{leaveDays}</TableCell>
              </TableRow>
            ))}
          </tbody>
        </ResponsiveTable>
      </TableWrap>
    </Card>
  );
}
