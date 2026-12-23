// Late arrivals per department as horizontal bars that grow from the inline start; every bar has its number.
import type { AttendanceReport } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';

const FULL_WIDTH_PERCENT = 100;

export function LateBars({ rows }: { rows: AttendanceReport['lateByDepartment'] }) {
  const { t } = useTranslation('reports');
  const { locale } = useLocale();
  const highest = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ul className="m-0 grid list-none gap-3.5 p-0" aria-label={t('lateTitle')}>
      {rows.map(({ department, count }) => (
        <li
          key={department?.id ?? 'none'}
          className="grid grid-cols-[180px_1fr_28px] items-center gap-2.5 text-ui-sm max-phone:grid-cols-[80px_1fr_24px]"
        >
          <span>{department?.name[locale] ?? t('noDepartment')}</span>
          <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
            <i
              className="block h-full rounded-full bg-primary"
              style={{ width: `${String(Math.round((count / highest) * FULL_WIDTH_PERCENT))}%` }}
            />
          </span>
          <b className="text-end tabular-nums">{count}</b>
        </li>
      ))}
    </ul>
  );
}
