// The team filters bar: name search, date, department and status, and Reset. For a team (not company) view the
// department is locked to your own, as in the prototype; the server limits the rows either way.
import type { TeamAttendance } from '@hrflow/shared';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Input, InputWithIcon } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useEmployeeFormOptions } from '@/features/employees/api/employees-api';
import { ALL, type TeamFilters } from '../api/attendance-api';

const STATUS_FILTERS = ['present', 'late', 'absent', 'leave'] as const;
const FILTER_WIDTH = 'w-40 max-phone:w-full';

interface TeamFiltersBarProps {
  filters: TeamFilters;
  data: TeamAttendance | undefined;
  onChange: (change: Partial<TeamFilters>) => void;
  onReset: () => void;
}

function DepartmentSelect({ filters, data, onChange }: Omit<TeamFiltersBarProps, 'onReset'>) {
  const { t } = useTranslation('team');
  const { locale } = useLocale();
  const company = data?.scope === 'company';
  const options = useEmployeeFormOptions(company);
  if (!company)
    return (
      <Select aria-label={t('department')} disabled value="own">
        <option value="own">{data?.department?.name[locale] ?? '—'}</option>
      </Select>
    );
  return (
    <Select
      aria-label={t('department')}
      value={filters.departmentId}
      onChange={(event) => {
        onChange({ departmentId: event.target.value });
      }}
    >
      <option value={ALL}>{t('allDepartments')}</option>
      {options.data?.departments.map((department) => (
        <option key={department.id} value={department.id}>
          {department.name[locale]}
        </option>
      ))}
    </Select>
  );
}

function StatusSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: TeamFiltersBarProps['onChange'];
}) {
  const { t } = useTranslation(['team', 'attendance']);
  return (
    <Select
      aria-label={t('status')}
      value={value}
      onChange={(event) => {
        onChange({ status: event.target.value });
      }}
    >
      <option value={ALL}>{t('allStatuses')}</option>
      {STATUS_FILTERS.map((status) => (
        <option key={status} value={status}>
          {t(`attendance:status.${status}`)}
        </option>
      ))}
    </Select>
  );
}

export function TeamFiltersBar({ filters, data, onChange, onReset }: TeamFiltersBarProps) {
  const { t } = useTranslation(['team', 'attendance']);
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-border px-5 py-3.5 max-phone:px-4 max-phone:py-3">
      <div className="min-w-45 grow">
        <InputWithIcon
          icon={Search}
          type="search"
          value={filters.q}
          placeholder={t('searchPlaceholder')}
          aria-label={t('search')}
          onChange={(event) => {
            onChange({ q: event.target.value });
          }}
        />
      </div>
      <div className={FILTER_WIDTH}>
        <Input
          type="date"
          dir="ltr"
          aria-label={t('date')}
          value={filters.date || (data?.date ?? '')}
          onChange={(event) => {
            onChange({ date: event.target.value });
          }}
        />
      </div>
      <div className={FILTER_WIDTH}>
        <DepartmentSelect filters={filters} data={data} onChange={onChange} />
      </div>
      <div className={FILTER_WIDTH}>
        <StatusSelect value={filters.status} onChange={onChange} />
      </div>
      <Button variant="ghost" onClick={onReset}>
        {t('reset')}
      </Button>
    </div>
  );
}
