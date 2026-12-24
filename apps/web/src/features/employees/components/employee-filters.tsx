// The filters bar from the prototype: a search box that grows, then department, role and status selects.
// Each control has an accessible name; "All …" options clear that filter, and "No department" finds the people
// without one.
import { EMPLOYEE_STATUSES, NO_DEPARTMENT, type EmployeeFormOptions } from '@hrflow/shared';
import { LoaderCircle, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { InputWithIcon } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Select } from '@/components/ui/select';
import { ALL, type EmployeeFilters } from '../api/employees-api';

interface EmployeeFiltersBarProps {
  filters: EmployeeFilters;
  options: EmployeeFormOptions | undefined;
  onChange: (change: Partial<EmployeeFilters>) => void;
  /** The list on screen still answers the previous search. */
  searching: boolean;
}

interface FilterSelectProps {
  label: string;
  allLabel: string;
  value: string;
  choices: readonly { value: string; label: string; keywords?: readonly string[] }[];
  onChange: (value: string) => void;
  /** A search box in the list, for lists that can grow (departments). */
  searchLabel?: string;
}

function FilterSelect(props: FilterSelectProps) {
  const { label, allLabel, value, choices, onChange, searchLabel } = props;
  const { t } = useTranslation('common');
  const options = [{ value: ALL, label: allLabel }, ...choices];
  return (
    <div className="w-40 max-phone:w-full">
      {searchLabel ? (
        <Combobox
          aria-label={label}
          searchLabel={searchLabel}
          emptyText={t('noMatches')}
          value={value}
          onValueChange={onChange}
          options={options}
          listClassName="min-w-[min(14rem,calc(100vw-16px))]"
        />
      ) : (
        <Select aria-label={label} value={value} onValueChange={onChange} options={options} />
      )}
    </div>
  );
}

interface SearchBoxProps {
  value: string;
  searching: boolean;
  onChange: (value: string) => void;
}

function SearchBox({ value, searching, onChange }: SearchBoxProps) {
  const { t } = useTranslation('employees');
  return (
    <div className="relative min-w-45 grow">
      <InputWithIcon
        icon={Search}
        type="search"
        value={value}
        placeholder={t('searchPlaceholder')}
        aria-label={t('search')}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="pe-9.5"
      />
      <span role="status" className="absolute inset-y-0 end-3 grid place-items-center">
        {searching ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin text-ink-muted motion-reduce:animate-none"
            />
            <span className="sr-only">{t('searching')}</span>
          </>
        ) : null}
      </span>
    </div>
  );
}

function useChoices(options: EmployeeFormOptions | undefined) {
  const { t } = useTranslation(['employees', 'common']);
  const { locale } = useLocale();
  return {
    departments: [
      { value: NO_DEPARTMENT, label: t('common:noDepartment') },
      ...(options?.departments ?? []).map((department) => ({
        value: department.id,
        label: department.name[locale],
        keywords: [department.name.ar, department.name.en],
      })),
    ],
    roles: (options?.roles ?? []).map((role) => ({ value: role.key, label: role.name[locale] })),
    statuses: EMPLOYEE_STATUSES.map((status) => ({ value: status, label: t(status) })),
  };
}

export function EmployeeFiltersBar(props: EmployeeFiltersBarProps) {
  const { filters, options, onChange, searching } = props;
  const { t } = useTranslation(['employees', 'common']);
  const choices = useChoices(options);
  const set = (key: keyof EmployeeFilters) => (value: string) => {
    onChange({ [key]: value });
  };
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-border px-5 py-3.5 max-phone:px-4 max-phone:py-3">
      <SearchBox value={filters.q} searching={searching} onChange={set('q')} />
      <FilterSelect
        label={t('department')}
        allLabel={t('allDepartments')}
        value={filters.departmentId}
        choices={choices.departments}
        onChange={set('departmentId')}
        searchLabel={t('common:searchDepartments')}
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
