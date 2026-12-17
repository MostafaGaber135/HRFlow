// The employees table from the prototype's `empBody`: person (avatar, name, email), department, role and
// status badges, hire date and a row menu; plus the skeleton, empty and error states and the "N of M" footer.
import type { EmployeeList, EmployeeRow } from '@hrflow/shared';
import {
  Check,
  Ellipsis,
  Lock,
  Pencil,
  Plus,
  RotateCw,
  Send,
  ShieldCheck,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useIsSelf } from '../hooks/use-is-self';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import {
  ResponsiveTable,
  TableCell,
  TableHead,
  TableRow,
  TableSkeletonRow,
  TableWrap,
  TABLE_EDGE_INSET,
} from '@/components/ui/table';
import { Ltr } from '@/lib/bidi';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';

const LOADING_ROWS = 6;
/** Name bars of 120, 140 and 160px, then the prototype's 90/60/60/70px bars. */
const NAME_BAR_WIDTHS = ['w-30', 'w-35', 'w-40'] as const;
const OTHER_BARS = ['w-22.5', 'w-15', 'w-15', 'w-17.5'] as const;

export interface RowActions {
  onEdit: (employee: EmployeeRow) => void;
  onToggleActive: (employee: EmployeeRow) => void;
  onResetPassword: (employee: EmployeeRow) => void;
  onResendInvite: (employee: EmployeeRow) => void;
  onCancelInvite: (employee: EmployeeRow) => void;
}

const STATUS_TONE = { active: 'success', invited: 'warning', inactive: 'neutral' } as const;

function TableHeader() {
  const { t } = useTranslation('employees');
  return (
    <thead>
      <TableRow>
        <TableHead>{t('columnEmployee')}</TableHead>
        <TableHead>{t('columnDepartment')}</TableHead>
        <TableHead>{t('columnRole')}</TableHead>
        <TableHead>{t('columnStatus')}</TableHead>
        <TableHead>{t('columnHired')}</TableHead>
        <TableHead>
          <span className="sr-only">{t('columnActions')}</span>
        </TableHead>
      </TableRow>
    </thead>
  );
}

/** Someone still invited can be invited again or removed; they have no password to reset yet. */
function InvitedMenu({ employee, actions }: { employee: EmployeeRow; actions: RowActions }) {
  const { t } = useTranslation('employees');
  type InviteKey = 'edit' | 'resendInvite' | 'cancelInvite';
  const item = (key: InviteKey, onSelect: (row: EmployeeRow) => void) => ({
    key,
    label: t(key),
    onSelect: () => {
      onSelect(employee);
    },
  });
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

function RowMenu({ employee, actions }: { employee: EmployeeRow; actions: RowActions }) {
  const { t } = useTranslation('employees');
  const isSelf = useIsSelf()(employee.id);
  if (employee.status === 'invited') return <InvitedMenu employee={employee} actions={actions} />;
  const active = employee.status === 'active';
  const edit = {
    key: 'edit',
    label: t('edit'),
    icon: Pencil,
    onSelect: () => {
      actions.onEdit(employee);
    },
  };
  const resetPassword = {
    key: 'reset-password',
    label: t('resetPassword'),
    icon: Lock,
    onSelect: () => {
      actions.onResetPassword(employee);
    },
  };
  const common = active ? [edit, resetPassword] : [edit];
  // Your own account cannot be deactivated (or reactivated) from here.
  if (isSelf) return <RowMenuTrigger items={common} />;
  return (
    <RowMenuTrigger
      items={[
        ...common,
        {
          key: 'toggle',
          label: active ? t('deactivate') : t('activate'),
          icon: active ? X : Check,
          tone: active ? 'danger' : 'default',
          onSelect: () => {
            actions.onToggleActive(employee);
          },
        },
      ]}
    />
  );
}

function RowMenuTrigger({ items }: { items: ComponentProps<typeof DropdownMenu>['items'] }) {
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

/** The status badge; an invite also says until when its link works. */
function StatusCell({ employee }: { employee: EmployeeRow }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const [now] = useState(() => Date.now());
  const badge = <Badge tone={STATUS_TONE[employee.status]}>{t(employee.status)}</Badge>;
  if (employee.status !== 'invited') return badge;
  const expiresAt = employee.inviteExpiresAt ? new Date(employee.inviteExpiresAt) : null;
  const expired = !expiresAt || expiresAt.getTime() <= now;
  return (
    <span className="grid justify-items-start gap-1">
      {badge}
      <small
        className={cn('text-(length:--text-caption)', expired ? 'text-danger' : 'text-ink-muted')}
      >
        {expired ? t('inviteExpired') : t('inviteExpires', { date: formatDate(expiresAt, locale) })}
      </small>
    </span>
  );
}

function EmployeeTableRow({ employee, actions }: { employee: EmployeeRow; actions: RowActions }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const name = employee.name[locale];
  const isAdmin = employee.role.key === 'admin';
  return (
    <TableRow>
      <TableCell card="title">
        <span className="flex items-center gap-2.5">
          <Avatar name={name} seed={employee.id} />
          <span className="grid leading-[1.35]">
            <b>{name}</b>
            <small className="text-start text-(length:--text-caption) text-ink-muted">
              <Ltr>{employee.email}</Ltr>
            </small>
          </span>
        </span>
      </TableCell>
      <TableCell label={t('columnDepartment')}>
        {employee.department?.name[locale] ?? '—'}
      </TableCell>
      <TableCell label={t('columnRole')}>
        <Badge tone={isAdmin ? 'info' : 'neutral'} icon={isAdmin ? ShieldCheck : undefined}>
          {employee.role.name[locale]}
        </Badge>
      </TableCell>
      <TableCell label={t('columnStatus')}>
        <StatusCell employee={employee} />
      </TableCell>
      <TableCell label={t('columnHired')}>
        {formatDate(new Date(`${employee.joinedOn}T12:00:00Z`), locale)}
      </TableCell>
      <TableCell card="end" className="w-14">
        <RowMenu employee={employee} actions={actions} />
      </TableCell>
    </TableRow>
  );
}

export function EmployeesSkeleton() {
  return (
    <TableWrap aria-busy="true" className={TABLE_EDGE_INSET}>
      <ResponsiveTable>
        <TableHeader />
        <tbody>
          {Array.from({ length: LOADING_ROWS }, (_, index) => (
            <TableSkeletonRow
              key={index}
              columns={[
                {
                  barClassName: NAME_BAR_WIDTHS[index % NAME_BAR_WIDTHS.length] ?? 'w-30',
                  withAvatar: true,
                },
                ...OTHER_BARS.map((barClassName) => ({ barClassName })),
                { barClassName: '' },
              ]}
            />
          ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}

export function EmployeesError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['employees', 'common']);
  return (
    <EmptyState
      tone="error"
      icon={TriangleAlert}
      title={t('errorTitle')}
      description={t('errorBody')}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <Icon icon={RotateCw} />
          {t('common:retry')}
        </Button>
      }
    />
  );
}

export function EmployeesEmpty({ onAdd }: { onAdd?: () => void }) {
  const { t } = useTranslation('employees');
  return (
    <EmptyState
      icon={Users}
      title={t('emptyTitle')}
      description={t('emptyBody')}
      action={
        onAdd ? (
          <Button size="sm" onClick={onAdd}>
            <Icon icon={Plus} />
            {t('add')}
          </Button>
        ) : undefined
      }
    />
  );
}

export function EmployeesTable({ list, actions }: { list: EmployeeList; actions: RowActions }) {
  const { t } = useTranslation('employees');
  return (
    <>
      <TableWrap className={TABLE_EDGE_INSET}>
        <ResponsiveTable>
          <TableHeader />
          <tbody>
            {list.items.map((employee) => (
              <EmployeeTableRow key={employee.id} employee={employee} actions={actions} />
            ))}
          </tbody>
        </ResponsiveTable>
      </TableWrap>
      <div className="flex items-center gap-2 border-t border-border px-5 py-3 text-body-sm text-ink-muted">
        {t('shownOfTotal', { shown: list.total, total: list.companyTotal })}
      </div>
    </>
  );
}
