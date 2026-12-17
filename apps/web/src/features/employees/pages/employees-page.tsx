// Screen 16, Employees (needs pp.edit for the menu item; the API checks every call): page header with
// "Add and invite employee", the filters and table card with its states, the add/edit drawer and the deactivate dialog.
import type { EmployeeRow } from '@hrflow/shared';
import { Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { useCan } from '@/features/authorization/can';
import { ApiRequestError } from '@/lib/api-client';
import {
  useEmployeeFormOptions,
  useEmployees,
  useSendPasswordLink,
  useSetEmployeeActive,
  type EmployeeFilters,
} from '../api/employees-api';
import { EmployeeDrawer } from '../components/employee-drawer';
import { EmployeeFiltersBar } from '../components/employee-filters';
import {
  EmployeesEmpty,
  EmployeesError,
  EmployeesSkeleton,
  EmployeesTable,
  type RowActions,
} from '../components/employees-table';
import { useEmployeeFilters } from '../hooks/use-employee-filters';
import { CancelInviteDialog, useInviteActions } from '../hooks/use-invite-actions';

function PageHeader({ onAdd }: { onAdd?: () => void }) {
  const { t } = useTranslation('employees');
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4 max-phone:mb-3.5">
      <div>
        <h1 className="m-0 text-title-lg max-phone:text-title-phone">{t('title')}</h1>
        <p className="m-0 mt-0.5 text-body-sm text-ink-muted">{t('subtitle')}</p>
      </div>
      {onAdd ? (
        <Button onClick={onAdd}>
          <Icon icon={Plus} />
          {t('add')}
        </Button>
      ) : null}
    </div>
  );
}

function useToggleActive() {
  const { t } = useTranslation(['employees', 'errors']);
  const { locale } = useLocale();
  const setActive = useSetEmployeeActive();
  const [confirming, setConfirming] = useState<EmployeeRow | null>(null);
  const run = (employee: EmployeeRow, active: boolean) => {
    setActive.mutate(
      { id: employee.id, active },
      {
        onSuccess: () => {
          const name = employee.name[locale];
          if (active) notify.success(t('activated'), name);
          else notify.warning(t('deactivated'), name);
        },
        onError: (error) => {
          const code = error instanceof ApiRequestError ? error.code : undefined;
          notify.danger(
            t(
              code === 'CANNOT_CHANGE_SELF' || code === 'FORBIDDEN'
                ? `errors:${code}`
                : 'errors:GENERIC',
            ),
          );
        },
      },
    );
  };
  const onToggleActive = (employee: EmployeeRow) => {
    if (employee.status !== 'inactive') setConfirming(employee);
    else run(employee, true);
  };
  const confirm = () => {
    if (confirming) run(confirming, false);
    setConfirming(null);
  };
  return { confirming, setConfirming, onToggleActive, confirm };
}

const LINK_ERRORS = ['FORBIDDEN', 'RATE_LIMITED', 'NETWORK'] as const;

function useResetPassword() {
  const { t } = useTranslation(['employees', 'errors']);
  const { locale } = useLocale();
  const sendLink = useSendPasswordLink();
  return (employee: EmployeeRow) => {
    sendLink.mutate(employee.id, {
      onSuccess: () => notify.success(t('resetLinkSent'), employee.name[locale]),
      onError: (error) => {
        const code = error instanceof ApiRequestError ? error.code : undefined;
        notify.danger(t(`errors:${LINK_ERRORS.find((known) => known === code) ?? 'GENERIC'}`));
      },
    });
  };
}

interface CardBodyProps {
  filters: EmployeeFilters;
  onAdd: (() => void) | undefined;
  actions: RowActions;
}

/** Asks before a deactivation; reactivating needs no confirmation. */
function DeactivateDialog({ toggle }: { toggle: ReturnType<typeof useToggleActive> }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  return (
    <ConfirmDialog
      open={toggle.confirming !== null}
      onOpenChange={(open) => {
        if (!open) toggle.setConfirming(null);
      }}
      icon={TriangleAlert}
      title={t('confirmTitle', { name: toggle.confirming?.name[locale] ?? '' })}
      description={t('confirmBody')}
      cancelLabel={t('cancel')}
      confirmLabel={t('confirmAction')}
      confirmVariant="destructive"
      onConfirm={toggle.confirm}
    />
  );
}

/** Loading, error, empty or the table, for the filters currently applied. */
function EmployeesCardBody({ filters, onAdd, actions }: CardBodyProps) {
  const employees = useEmployees(filters);
  if (employees.isPending) return <EmployeesSkeleton />;
  if (employees.isError)
    return (
      <EmployeesError
        onRetry={() => {
          void employees.refetch();
        }}
      />
    );
  if (employees.data.items.length === 0) return <EmployeesEmpty onAdd={onAdd} />;
  return <EmployeesTable list={employees.data} actions={actions} />;
}

function useRowActions(
  onEdit: (employee: EmployeeRow) => void,
  toggle: ReturnType<typeof useToggleActive>,
  invites: ReturnType<typeof useInviteActions>,
): RowActions {
  return {
    onEdit,
    onToggleActive: toggle.onToggleActive,
    onResetPassword: useResetPassword(),
    onResendInvite: invites.onResendInvite,
    onCancelInvite: invites.onCancelInvite,
  };
}

export function EmployeesPage() {
  const { t } = useTranslation('employees');
  const canEdit = useCan('pp.edit');
  const { filters, applied, update } = useEmployeeFilters();
  const options = useEmployeeFormOptions();
  const [editing, setEditing] = useState<EmployeeRow | null | undefined>(undefined);
  const toggle = useToggleActive();
  const invites = useInviteActions();
  const onAdd = canEdit
    ? () => {
        setEditing(null);
      }
    : undefined;
  const actions = useRowActions(setEditing, toggle, invites);
  return (
    <>
      <PageHeader onAdd={onAdd} />
      <Card className="overflow-hidden">
        <CardHeader>
          {/* 36px line box: the prototype's header row is as tall as its 36px state switcher, a demo-only control. */}
          <CardTitle className="text-card-title leading-9">{t('cardTitle')}</CardTitle>
        </CardHeader>
        <EmployeeFiltersBar filters={filters} options={options.data} onChange={update} />
        <EmployeesCardBody filters={applied} onAdd={onAdd} actions={actions} />
      </Card>
      <EmployeeDrawer
        employee={editing}
        options={options.data}
        onRetryOptions={options.isError ? () => void options.refetch() : undefined}
        onClose={() => {
          setEditing(undefined);
        }}
      />
      <DeactivateDialog toggle={toggle} />
      <CancelInviteDialog actions={invites} />
    </>
  );
}
