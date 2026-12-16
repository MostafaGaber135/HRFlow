// The report's filters: period, department and the Chart / Table switch.
import { REPORT_RANGE_DAYS, type AttendanceReport } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { SegmentedControl } from '@/components/ui/segmented-control';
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
          onChange={(event) => {
            const range = REPORT_RANGE_DAYS.find((days) => days === event.target.value);
            if (range) onChange({ range });
          }}
        >
          {REPORT_RANGE_DAYS.map((days) => (
            <option key={days} value={days}>
              {t(`lastDays.${days}`)}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function DepartmentSelect({
  filters,
  departments,
  onChange,
}: FilterSelectProps & Pick<ReportFiltersProps, 'departments'>) {
  const { t } = useTranslation('reports');
  const { locale } = useLocale();
  return (
    <Field label={t('department')} className={FIELD_CLASS}>
      {(control) => (
        <Select
          {...control}
          value={filters.departmentId}
          onChange={(event) => {
            onChange({ departmentId: event.target.value });
          }}
        >
          <option value={ALL_DEPARTMENTS}>{t('allDepartments')}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name[locale]}
            </option>
          ))}
        </Select>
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
