// The employees table from the prototype's `empBody`: person (avatar, name, employee number, email), department, role and
// status badges, hire date and a row menu; plus the skeleton, empty and error states and the "N of M" footer.
import type { EmployeeList, EmployeeRow } from '@hrflow/shared';
import { Crown, Plus, RotateCw, ShieldCheck, TriangleAlert, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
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
import { EmployeeRowMenu, type RowActions } from './employee-row-menu';

const LOADING_ROWS = 6;
/** Name bars of 120, 140 and 160px, then the prototype's 90/60/60/70px bars. */
const NAME_BAR_WIDTHS = ['w-30', 'w-35', 'w-40'] as const;
const OTHER_BARS = ['w-22.5', 'w-15', 'w-15', 'w-17.5'] as const;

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

function RoleBadges({ employee }: { employee: EmployeeRow }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const isAdmin = employee.role.key === 'admin';
  return (
    <>
      <Badge tone={isAdmin ? 'info' : 'neutral'} icon={isAdmin ? ShieldCheck : undefined}>
        {employee.role.name[locale]}
      </Badge>
      {employee.isOwner ? (
        <Badge tone="neutral" icon={Crown} className="ms-1.5">
          {t('owner')}
        </Badge>
      ) : null}
    </>
  );
}

function EmployeeTableRow({ employee, actions }: { employee: EmployeeRow; actions: RowActions }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const name = employee.name[locale];
  return (
    <TableRow>
      <TableCell card="title">
        <span className="flex items-center gap-2.5">
          <Avatar name={name} seed={employee.id} />
          <span className="grid leading-[1.35]">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <b>{name}</b>
              {employee.employeeNumber ? (
                <small className="text-(length:--text-caption) text-ink-muted tabular-nums">
                  <Ltr>{employee.employeeNumber}</Ltr>
                </small>
              ) : null}
            </span>
            {employee.email ? (
              <small className="text-start text-(length:--text-caption) text-ink-muted">
                <Ltr>{employee.email}</Ltr>
              </small>
            ) : null}
          </span>
        </span>
      </TableCell>
      <TableCell label={t('columnDepartment')}>
        {employee.department?.name[locale] ?? '—'}
      </TableCell>
      <TableCell label={t('columnRole')}>
        <RoleBadges employee={employee} />
      </TableCell>
      <TableCell label={t('columnStatus')}>
        <StatusCell employee={employee} />
      </TableCell>
      <TableCell label={t('columnHired')} className="whitespace-nowrap">
        {formatDate(new Date(`${employee.joinedOn}T12:00:00Z`), locale)}
      </TableCell>
      <TableCell card="end" className="w-14">
        <EmployeeRowMenu employee={employee} actions={actions} />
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
  const offered = list.viewerIsOwner ? actions : { ...actions, onTransferOwnership: undefined };
  return (
    <>
      <TableWrap className={TABLE_EDGE_INSET}>
        <ResponsiveTable>
          <TableHeader />
          <tbody>
            {list.items.map((employee) => (
              <EmployeeTableRow key={employee.id} employee={employee} actions={offered} />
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
