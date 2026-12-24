// The roles x permissions table from the prototype's `tbl perm`: a muted row per permission group, one centred
// checkbox per role, the locked Company Admin column disabled, and the lock note in the table footer.
import {
  isPayrollPermission,
  PERMISSION_GROUPS,
  type PermissionKey,
  type RoleSummary,
} from '@hrflow/shared';
import { Lock } from 'lucide-react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Checkbox } from '@/components/ui/checkbox';
import { Icon } from '@/components/ui/icon';
import { Table, TableCell, TableHead, TableSkeletonRow, TableWrap } from '@/components/ui/table';
import type { PermissionDraft } from '../hooks/use-permission-draft';

/** Rows shown while loading: one per permission in the design's first group, plus its group row. */
const LOADING_ROWS = 4;
/** The permission stays in sight where a small phone has to scroll to the last role. */
const NAME_CELL = 'max-phone:sticky max-phone:start-0 max-phone:z-1';
const EDGE_CELL = 'first:ps-5 last:pe-5 max-phone:px-1.5 max-phone:first:ps-3 max-phone:last:pe-2';

function GroupRow({ label, span }: { label: string; span: number }) {
  return (
    <tr>
      <TableCell
        colSpan={span}
        className="bg-muted px-5 py-2 text-caption leading-[inherit] font-bold text-ink-muted"
      >
        {label}
      </TableCell>
    </tr>
  );
}

interface PermissionRowProps {
  permission: PermissionKey;
  roles: readonly RoleSummary[];
  draft: PermissionDraft;
  disabled: boolean;
}

function PermissionRow({ permission, roles, draft, disabled }: PermissionRowProps) {
  const { t } = useTranslation('roles');
  const { locale } = useLocale();
  const label = t(`permissions.${permission}`);
  const canGrant = (role: RoleSummary, key: PermissionKey) =>
    isPayrollPermission(key) ? role.payrollEditable : !role.locked;
  return (
    <tr>
      <TableCell className={`${EDGE_CELL} ${NAME_CELL} bg-surface`}>{label}</TableCell>
      {roles.map((role) => (
        <TableCell key={role.id} className={`text-center ${EDGE_CELL}`}>
          <Checkbox
            className="align-middle"
            checked={draft.isGranted(role, permission)}
            disabled={disabled || !canGrant(role, permission)}
            aria-label={`${label} — ${role.name[locale]}`}
            onCheckedChange={(checked) => {
              draft.toggle(role, permission, checked === true);
            }}
          />
        </TableCell>
      ))}
    </tr>
  );
}

export function MatrixHeader({ roles }: { roles: readonly RoleSummary[] }) {
  const { t } = useTranslation('roles');
  const { locale } = useLocale();
  return (
    <thead>
      <tr>
        <TableHead className={`${EDGE_CELL} ${NAME_CELL} max-phone:whitespace-normal`}>
          {t('permission')}
        </TableHead>
        {roles.map((role) => (
          <TableHead
            key={role.id}
            className={`text-center ${EDGE_CELL} max-phone:whitespace-normal`}
          >
            {role.name[locale]}
          </TableHead>
        ))}
      </tr>
    </thead>
  );
}

export function LockedNote() {
  const { t } = useTranslation('roles');
  return (
    <div className="flex items-center gap-2 border-t border-border px-5 py-3 text-body-sm text-ink-muted">
      <Icon icon={Lock} size="sm" />
      <span className="grid gap-0.5">
        <span>{t('lockedNote')}</span>
        <span>{t('payrollNote')}</span>
      </span>
    </div>
  );
}

interface PermissionMatrixProps {
  roles: readonly RoleSummary[];
  draft: PermissionDraft;
  saving: boolean;
}

export function PermissionMatrix({ roles, draft, saving }: PermissionMatrixProps) {
  const { t } = useTranslation('roles');
  return (
    <>
      <TableWrap data-matrix="">
        {/* Rows keep the page's line height (24px Arabic, 22px English), as the prototype's table does. */}
        <Table className="leading-[inherit]">
          <MatrixHeader roles={roles} />
          <tbody>
            {PERMISSION_GROUPS.map(({ group, keys }) => (
              <Fragment key={group}>
                <GroupRow label={t(`groups.${group}`)} span={roles.length + 1} />
                {keys.map((permission) => (
                  <PermissionRow
                    key={permission}
                    permission={permission}
                    roles={roles}
                    draft={draft}
                    disabled={saving}
                  />
                ))}
              </Fragment>
            ))}
          </tbody>
        </Table>
      </TableWrap>
      <LockedNote />
    </>
  );
}

/** Skeleton matching the matrix: a permission column and three role columns. */
export function PermissionMatrixSkeleton() {
  const { t } = useTranslation('table');
  return (
    <TableWrap aria-busy="true" aria-label={t('loading')}>
      <Table>
        <tbody>
          {Array.from({ length: LOADING_ROWS }, (_, index) => (
            <TableSkeletonRow
              key={index}
              columns={[
                { barClassName: 'w-50' },
                { barClassName: 'mx-auto w-4.5' },
                { barClassName: 'mx-auto w-4.5' },
                { barClassName: 'mx-auto w-4.5' },
              ]}
            />
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}
