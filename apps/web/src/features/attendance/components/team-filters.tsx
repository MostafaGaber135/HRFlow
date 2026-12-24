// The team filters bar: name search, date, department and status, and Reset. For a team (not company) view the
// department is locked to your own, as in the prototype; the server limits the rows either way.
import { NO_DEPARTMENT, TEAM_STATUS_FILTERS, type TeamAttendance } from '@hrflow/shared';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { InputWithIcon } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Select } from '@/components/ui/select';
import { useEmployeeFormOptions } from '@/features/employees/api/employees-api';
import { ALL, type TeamFilters } from '../api/attendance-api';
import { DateInput } from '@/components/ui/date-input';

/** In rem, so a larger text size of the browser keeps the date and its button side by side. */
const FILTER_WIDTH = 'w-[10rem] max-phone:w-full';

interface TeamFiltersBarProps {
  filters: TeamFilters;
  data: TeamAttendance | undefined;
  onChange: (change: Partial<TeamFilters>) => void;
  onReset: () => void;
}

function DepartmentSelect({ filters, data, onChange }: Omit<TeamFiltersBarProps, 'onReset'>) {
  const { t } = useTranslation(['team', 'common']);
  const { locale } = useLocale();
  const company = data?.scope === 'company';
  const options = useEmployeeFormOptions(company);
  if (!company)
    return (
      <Select
        aria-label={t('department')}
        disabled
        value="own"
        onValueChange={() => undefined}
        options={[
          { value: 'own', label: data?.department?.name[locale] ?? t('common:noDepartment') },
        ]}
      />
    );
  return (
    <Combobox
      aria-label={t('department')}
      searchLabel={t('common:searchDepartments')}
      emptyText={t('common:noMatches')}
      value={filters.departmentId}
      onValueChange={(departmentId) => {
        onChange({ departmentId });
      }}
      options={[
        { value: ALL, label: t('allDepartments') },
        { value: NO_DEPARTMENT, label: t('common:noDepartment') },
        ...(options.data?.departments ?? []).map((department) => ({
          value: department.id,
          label: department.name[locale],
          keywords: [department.name.ar, department.name.en],
        })),
      ]}
    />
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
      onValueChange={(status) => {
        onChange({ status });
      }}
      options={[
        { value: ALL, label: t('allStatuses') },
        ...TEAM_STATUS_FILTERS.map((status) => ({
          value: status,
          label: t(`attendance:status.${status}`),
        })),
      ]}
    />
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
        <DateInput
          label={t('date')}
          value={filters.date || (data?.date ?? '')}
          onChange={(date) => {
            onChange({ date });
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
