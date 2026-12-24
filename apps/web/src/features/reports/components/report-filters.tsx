// The report's filters: period, department and the Chart / Table switch.
import { NO_DEPARTMENT, REPORT_RANGE_DAYS, type AttendanceReport } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Combobox } from '@/components/ui/combobox';
import { Select } from '@/components/ui/select';
import { ALL_DEPARTMENTS, type ReportFilters } from '../api/reports-api';

export type ReportView = 'chart' | 'table';

interface ReportFiltersProps {
  filters: ReportFilters;
  departments: AttendanceReport['departments'];
  view: ReportView;
  onChange: (change: Partial<ReportFilters>) => void;
  onViewChange: (view: ReportView) => void;
}

const FIELD_CLASS = 'w-40 max-phone:w-full';

type FilterSelectProps = Pick<ReportFiltersProps, 'filters' | 'onChange'>;

function RangeSelect({ filters, onChange }: FilterSelectProps) {
  const { t } = useTranslation('reports');
  return (
    <Field label={t('range')} className={FIELD_CLASS}>
      {(control) => (
        <Select
          {...control}
          value={filters.range}
          onValueChange={(value) => {
            const range = REPORT_RANGE_DAYS.find((days) => days === value);
            if (range) onChange({ range });
          }}
          options={REPORT_RANGE_DAYS.map((days) => ({ value: days, label: t(`lastDays.${days}`) }))}
        />
      )}
    </Field>
  );
}

function DepartmentSelect({
  filters,
  departments,
  onChange,
}: FilterSelectProps & Pick<ReportFiltersProps, 'departments'>) {
  const { t } = useTranslation(['reports', 'common']);
  const { locale } = useLocale();
  return (
    <Field label={t('department')} className={FIELD_CLASS}>
      {(control) => (
        <Combobox
          {...control}
          searchLabel={t('common:searchDepartments')}
          emptyText={t('common:noMatches')}
          listClassName="min-w-[min(14rem,calc(100vw-16px))]"
          value={filters.departmentId}
          onValueChange={(departmentId) => {
            onChange({ departmentId });
          }}
          options={[
            { value: ALL_DEPARTMENTS, label: t('allDepartments') },
            { value: NO_DEPARTMENT, label: t('noDepartment') },
            ...departments.map((department) => ({
              value: department.id,
              label: department.name[locale],
              keywords: [department.name.ar, department.name.en],
            })),
          ]}
        />
      )}
    </Field>
  );
}

export function ReportFiltersCard(props: ReportFiltersProps) {
  const { filters, departments, view, onChange, onViewChange } = props;
  const { t } = useTranslation('reports');
  return (
    <Card className="flex flex-wrap items-end gap-3 px-5 py-3.5 max-phone:px-4 max-phone:py-3">
      <RangeSelect filters={filters} onChange={onChange} />
      <DepartmentSelect filters={filters} departments={departments} onChange={onChange} />
      <div className="grow" />
      <SegmentedControl
        label={t('view')}
        value={view}
        onValueChange={onViewChange}
        options={[
          { value: 'chart', label: t('chart') },
          { value: 'table', label: t('table') },
        ]}
      />
    </Card>
  );
}
