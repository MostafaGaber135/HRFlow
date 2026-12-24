// The activity log's filters: who, what kind of thing, which action, and the first and last day. Choosing a kind
// leaves only its actions in the action list.
import {
  AUDIT_ACTIONS,
  AUDIT_ACTIONS_BY_ENTITY,
  AUDIT_ENTITIES,
  SYSTEM_ACTOR,
  type AuditAction,
} from '@hrflow/shared';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Select } from '@/components/ui/select';
import { ALL, NO_FILTERS, isFiltered, useAuditActors, type AuditFilters } from '../api/audit-api';

interface FilterProps {
  filters: AuditFilters;
  onChange: (change: Partial<AuditFilters>) => void;
}

const FIELD_CLASS = 'w-44 max-phone:w-full';

function ActorFilter({ filters, onChange }: FilterProps) {
  const { t } = useTranslation(['audit', 'common']);
  const { locale } = useLocale();
  const people = useAuditActors().data ?? [];
  return (
    <Field label={t('actor')} className={FIELD_CLASS}>
      {(control) => (
        <Combobox
          {...control}
          searchLabel={t('searchActors')}
          emptyText={t('common:noMatches')}
          listClassName="min-w-[min(14rem,calc(100vw-16px))]"
          value={filters.actor}
          onValueChange={(actor) => {
            onChange({ actor });
          }}
          options={[
            { value: ALL, label: t('everyone') },
            { value: SYSTEM_ACTOR, label: t('system') },
            ...people.map(({ id, name }) => ({
              value: id,
              label: name[locale],
              keywords: [name.ar, name.en],
            })),
          ]}
        />
      )}
    </Field>
  );
}

function EntityFilter({ filters, onChange }: FilterProps) {
  const { t } = useTranslation('audit');
  return (
    <Field label={t('entity')} className={FIELD_CLASS}>
      {(control) => (
        <Select
          {...control}
          value={filters.entity}
          onValueChange={(entity) => {
            onChange({ entity: entity as AuditFilters['entity'], action: ALL });
          }}
          options={[
            { value: ALL, label: t('allEntities') },
            ...AUDIT_ENTITIES.map((entity) => ({ value: entity, label: t(`entities.${entity}`) })),
          ]}
        />
      )}
    </Field>
  );
}

function ActionFilter({ filters, onChange }: FilterProps) {
  const { t } = useTranslation(['audit', 'common']);
  const actions: readonly AuditAction[] =
    filters.entity === ALL ? AUDIT_ACTIONS : AUDIT_ACTIONS_BY_ENTITY[filters.entity];
  return (
    <Field label={t('action')} className="w-54 max-phone:w-full">
      {(control) => (
        <Combobox
          {...control}
          searchLabel={t('searchActions')}
          emptyText={t('common:noMatches')}
          listClassName="min-w-[min(18rem,calc(100vw-16px))]"
          value={filters.action}
          onValueChange={(action) => {
            onChange({ action: action as AuditFilters['action'] });
          }}
          options={[
            { value: ALL, label: t('allActions') },
            ...actions.map((action) => ({ value: action, label: t(`actions.${action}`) })),
          ]}
        />
      )}
    </Field>
  );
}

/** The two days keep each other in order: the first cannot be after the last. */
function DateFilters({ filters, onChange }: FilterProps) {
  const { t } = useTranslation('audit');
  return (
    <div className="flex min-w-0 gap-3 max-phone:contents">
      <Field label={t('from')} className="w-56 min-w-0 max-phone:w-full">
        {(control) => (
          <DateInput
            {...control}
            label={t('from')}
            value={filters.from}
            max={filters.to || undefined}
            onChange={(from) => {
              onChange({ from });
            }}
          />
        )}
      </Field>
      <Field label={t('to')} className="w-56 min-w-0 max-phone:w-full">
        {(control) => (
          <DateInput
            {...control}
            label={t('to')}
            value={filters.to}
            min={filters.from || undefined}
            onChange={(to) => {
              onChange({ to });
            }}
          />
        )}
      </Field>
    </div>
  );
}

export function AuditFiltersBar({ filters, onChange }: FilterProps) {
  const { t } = useTranslation('table');
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-border px-5 py-3.5 max-phone:px-4 max-phone:py-3">
      <ActorFilter filters={filters} onChange={onChange} />
      <EntityFilter filters={filters} onChange={onChange} />
      <ActionFilter filters={filters} onChange={onChange} />
      <DateFilters filters={filters} onChange={onChange} />
      {isFiltered(filters) ? (
        <Button
          variant="ghost"
          onClick={() => {
            onChange(NO_FILTERS);
          }}
        >
          <Icon icon={X} size="sm" />
          {t('clearFilters')}
        </Button>
      ) : null}
    </div>
  );
}
