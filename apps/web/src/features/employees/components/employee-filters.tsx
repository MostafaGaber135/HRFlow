// The filters bar from the prototype: a search box that grows, then department, role and status selects.
// Each control has an accessible name; "All …" options clear that filter.
import { EMPLOYEE_STATUSES, type EmployeeFormOptions } from '@hrflow/shared';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { InputWithIcon } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ALL, type EmployeeFilters } from '../api/employees-api';

interface EmployeeFiltersBarProps {
  filters: EmployeeFilters;
  options: EmployeeFormOptions | undefined;
  onChange: (change: Partial<EmployeeFilters>) => void;
}

interface FilterSelectProps {
  label: string;
  allLabel: string;
  value: string;
  choices: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}

function FilterSelect({ label, allLabel, value, choices, onChange }: FilterSelectProps) {
  return (
    <div className="w-40 max-phone:w-full">
      <Select
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value={ALL}>{allLabel}</option>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation('employees');
  return (
    <div className="min-w-45 grow">
      <InputWithIcon
        icon={Search}
        type="search"
        value={value}
        placeholder={t('searchPlaceholder')}
        aria-label={t('search')}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}

function useChoices(options: EmployeeFormOptions | undefined) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  return {
    departments: (options?.departments ?? []).map((department) => ({
      value: department.id,
      label: department.name[locale],
    })),
    roles: (options?.roles ?? []).map((role) => ({ value: role.key, label: role.name[locale] })),
    statuses: EMPLOYEE_STATUSES.map((status) => ({ value: status, label: t(status) })),
  };
}

export function EmployeeFiltersBar({ filters, options, onChange }: EmployeeFiltersBarProps) {
  const { t } = useTranslation('employees');
  const choices = useChoices(options);
  const set = (key: keyof EmployeeFilters) => (value: string) => {
    onChange({ [key]: value });
  };
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-border px-5 py-3.5 max-phone:px-4 max-phone:py-3">
      <SearchBox value={filters.q} onChange={set('q')} />
      <FilterSelect
        label={t('department')}
        allLabel={t('allDepartments')}
        value={filters.departmentId}
        choices={choices.departments}
        onChange={set('departmentId')}
      />
      <FilterSelect
        label={t('role')}
        allLabel={t('allRoles')}
        value={filters.role}
        choices={choices.roles}
        onChange={set('role')}
      />
      <FilterSelect
        label={t('status')}
        allLabel={t('allStatuses')}
        value={filters.status}
        choices={choices.statuses}
        onChange={set('status')}
      />
    </div>
  );
}
