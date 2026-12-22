// The "…" menu of one row in the employees table: edit, reset password, transfer ownership and (de)activate; for an
// invited person edit, resend and cancel. It offers only what the server would accept from this viewer.
import type { EmployeeRow } from '@hrflow/shared';
import { Check, Crown, Ellipsis, Lock, Pencil, Send, X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { useIsSelf } from '../hooks/use-is-self';

export interface RowActions {
  onEdit: (employee: EmployeeRow) => void;
  onToggleActive: (employee: EmployeeRow) => void;
  onResetPassword: (employee: EmployeeRow) => void;
  onResendInvite: (employee: EmployeeRow) => void;
  onCancelInvite: (employee: EmployeeRow) => void;
  /** Only for the owner. */
  onTransferOwnership?: (employee: EmployeeRow) => void;
}

type MenuItems = ComponentProps<typeof DropdownMenu>['items'];
type ItemKey =
  | 'edit'
  | 'resetPassword'
  | 'transferOwnership'
  | 'deactivate'
  | 'activate'
  | 'resendInvite'
  | 'cancelInvite';

function RowMenuTrigger({ items }: { items: MenuItems }) {
  const { t } = useTranslation('employees');
  return (
    <DropdownMenu
      trigger={
        <IconButton label={t('actions')}>
          <Icon icon={Ellipsis} />
        </IconButton>
      }
      items={items}
    />
  );
}

/** Items labelled by their key, each acting on this row's person. */
function useItem(employee: EmployeeRow) {
  const { t } = useTranslation('employees');
  return (key: ItemKey, onSelect: (row: EmployeeRow) => void) => ({
    key,
    label: t(key),
    onSelect: () => {
      onSelect(employee);
    },
  });
}

interface RowMenuProps {
  employee: EmployeeRow;
  actions: RowActions;
}

/** Someone still invited can be invited again or removed; they have no password to reset yet. */
function InvitedMenu({ employee, actions }: RowMenuProps) {
  const item = useItem(employee);
  return (
    <RowMenuTrigger
      items={[
        { ...item('edit', actions.onEdit), icon: Pencil },
        { ...item('resendInvite', actions.onResendInvite), icon: Send },
        { ...item('cancelInvite', actions.onCancelInvite), icon: X, tone: 'danger' },
      ]}
    />
  );
}

export function EmployeeRowMenu({ employee, actions }: RowMenuProps) {
  const item = useItem(employee);
  const isSelf = useIsSelf()(employee.id);
  if (employee.status === 'invited') return <InvitedMenu employee={employee} actions={actions} />;
  const { onEdit, onResetPassword, onTransferOwnership, onToggleActive } = actions;
  const edit = { ...item('edit', onEdit), icon: Pencil };
  const reset = { ...item('resetPassword', onResetPassword), icon: Lock };
  const active = employee.status === 'active';
  // Your own account cannot be deactivated (or reactivated) from here, nor can the owner's by other admins.
  const fixed = isSelf || employee.isOwner;
  if (!active)
    return (
      <RowMenuTrigger
        items={fixed ? [edit] : [edit, { ...item('activate', onToggleActive), icon: Check }]}
      />
    );
  if (fixed) return <RowMenuTrigger items={[edit, reset]} />;
  const transfer =
    onTransferOwnership && employee.role.key === 'admin'
      ? [{ ...item('transferOwnership', onTransferOwnership), icon: Crown }]
      : [];
  const deactivate = { ...item('deactivate', onToggleActive), icon: X, tone: 'danger' as const };
  return <RowMenuTrigger items={[edit, reset, ...transfer, deactivate]} />;
}
