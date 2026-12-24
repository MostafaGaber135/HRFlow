// Unsaved edits to the matrix, as in the prototype: ticking boxes changes a local draft, "Save changes" sends
// it and "Discard" drops it. Of a locked role only payroll can change, which the owner alone may open to it.
import {
  isPayrollPermission,
  type PermissionKey,
  type RoleSummary,
  type UpdateRolePermissionsInput,
} from '@hrflow/shared';
import { useCallback, useMemo, useState } from 'react';

type Draft = Readonly<Record<string, readonly PermissionKey[]>>;

export interface PermissionDraft {
  isGranted: (role: RoleSummary, key: PermissionKey) => boolean;
  toggle: (role: RoleSummary, key: PermissionKey, granted: boolean) => void;
  dirty: boolean;
  changes: UpdateRolePermissionsInput | null;
  reset: () => void;
}

const sameKeys = (left: readonly PermissionKey[], right: readonly PermissionKey[]) =>
  left.length === right.length && left.every((key) => right.includes(key));

/** The draft's grants for roles that now differ from the saved ones. */
function changedRoles(roles: readonly RoleSummary[], draft: Draft) {
  return roles.flatMap((role) => {
    const permissions = draft[role.id];
    return permissions && !sameKeys(permissions, role.permissions)
      ? [{ roleId: role.id, permissions: [...permissions] }]
      : [];
  });
}

export function usePermissionDraft(roles: readonly RoleSummary[]): PermissionDraft {
  const [draft, setDraft] = useState<Draft>({});
  const grantsOf = useCallback((role: RoleSummary) => draft[role.id] ?? role.permissions, [draft]);
  const toggle = useCallback(
    (role: RoleSummary, key: PermissionKey, granted: boolean) => {
      if (role.locked && !isPayrollPermission(key)) return;
      const current = grantsOf(role).filter((candidate) => candidate !== key);
      setDraft((previous) => ({ ...previous, [role.id]: granted ? [...current, key] : current }));
    },
    [grantsOf],
  );
  const changes = useMemo(() => {
    const changed = changedRoles(roles, draft);
    return changed.length > 0 ? { roles: changed } : null;
  }, [roles, draft]);
  return {
    isGranted: (role, key) => grantsOf(role).includes(key),
    toggle,
    dirty: changes !== null,
    changes,
    reset: () => {
      setDraft({});
    },
  };
}
