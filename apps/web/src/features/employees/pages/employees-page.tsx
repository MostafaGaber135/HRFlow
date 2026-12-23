// Screen 16, Employees (needs pp.edit for the menu item; the API checks every call): page header with
// "Add and invite employee", the filters and table card with its states, the add/edit drawer and the deactivate dialog.
import type { EmployeeRow } from '@hrflow/shared';
import { Lock, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { useCan } from '@/features/authorization/can';
import { useErrorText } from '@/lib/use-error-text';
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
} from '../components/employees-table';
import type { RowActions } from '../components/employee-row-menu';
import { TransferOwnershipDrawer } from '../components/transfer-ownership-drawer';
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
  const { t } = useTranslation('employees');
  const errorText = useErrorText();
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
        onError: (error) => notify.danger(errorText(error)),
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

function useResetPassword() {
  const { t } = useTranslation('employees');
  const errorText = useErrorText();
  const { locale } = useLocale();
  const sendLink = useSendPasswordLink();
  const [asking, setAsking] = useState<EmployeeRow | null>(null);
  const confirm = () => {
    if (!asking) return;
    sendLink.mutate(asking.id, {
      onSuccess: () => notify.success(t('resetLinkSent'), asking.name[locale]),
      onError: (error) => notify.danger(errorText(error)),
    });
    setAsking(null);
  };
  return { asking, setAsking, confirm };
}

/** Says what the person will receive before anything is sent. */
function ResetPasswordDialog({ reset }: { reset: ReturnType<typeof useResetPassword> }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  return (
    <ConfirmDialog
      open={reset.asking !== null}
      onOpenChange={(open) => {
        if (!open) reset.setAsking(null);
      }}
      icon={Lock}
      title={t('resetPasswordTitle', { name: reset.asking?.name[locale] ?? '' })}
      description={t('resetPasswordBody')}
      cancelLabel={t('cancel')}
      confirmLabel={t('resetPasswordAction')}
      onConfirm={reset.confirm}
    />
  );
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

interface PageDialogsProps {
  toggle: ReturnType<typeof useToggleActive>;
  reset: ReturnType<typeof useResetPassword>;
  invites: ReturnType<typeof useInviteActions>;
  newOwner: EmployeeRow | null;
  onNewOwner: (employee: EmployeeRow | null) => void;
}

/** What the row menus open besides the edit drawer. */
function PageDialogs({ toggle, reset, invites, newOwner, onNewOwner }: PageDialogsProps) {
  return (
    <>
      <TransferOwnershipDrawer
        to={newOwner}
        onClose={() => {
          onNewOwner(null);
        }}
      />
      <DeactivateDialog toggle={toggle} />
      <ResetPasswordDialog reset={reset} />
      <CancelInviteDialog actions={invites} />
    </>
  );
}

export function EmployeesPage() {
  const { t } = useTranslation('employees');
  const canEdit = useCan('pp.edit');
  const { filters, applied, update } = useEmployeeFilters();
  const options = useEmployeeFormOptions();
  const [editing, setEditing] = useState<EmployeeRow | null | undefined>(undefined);
  const [newOwner, setNewOwner] = useState<EmployeeRow | null>(null);
  const toggle = useToggleActive();
  const reset = useResetPassword();
  const invites = useInviteActions();
  const employees = useEmployees(applied);
  const onAdd = canEdit
    ? () => {
        setEditing(null);
      }
    : undefined;
  const actions: RowActions = {
    onEdit: setEditing,
    onTransferOwnership: setNewOwner,
    onToggleActive: toggle.onToggleActive,
    onResetPassword: reset.setAsking,
    onResendInvite: invites.onResendInvite,
    onCancelInvite: invites.onCancelInvite,
  };
  return (
    <>
      <PageHeader onAdd={onAdd} />
      <Card className="overflow-hidden">
        <CardHeader>
          {/* 36px line box: the prototype's header row is as tall as its 36px state switcher, a demo-only control. */}
          <CardTitle className="text-card-title leading-9">{t('cardTitle')}</CardTitle>
        </CardHeader>
        <EmployeeFiltersBar
          filters={filters}
          options={options.data}
          onChange={update}
          searching={filters.q !== applied.q || employees.isPlaceholderData}
        />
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
      <PageDialogs
        toggle={toggle}
        reset={reset}
        invites={invites}
        newOwner={newOwner}
        onNewOwner={setNewOwner}
      />
    </>
  );
}
