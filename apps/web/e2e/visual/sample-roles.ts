// The three system roles with the default matrix, as GET /api/roles returns them for the sample company.
// Shared by the screen fixtures, the employee fixtures and the flows tests.
import {
  DEFAULT_ROLE_NAMES,
  DEFAULT_ROLE_PERMISSIONS,
  LOCKED_ROLE_KEY,
  ROLE_DISPLAY_ORDER,
  type RoleSummary,
} from '@hrflow/shared';

/** The default matrix the prototype's roles screen shows. */
export const SAMPLE_ROLES: RoleSummary[] = ROLE_DISPLAY_ORDER.map((key, index) => ({
  id: `00000000-0000-4000-8000-00000000010${String(index)}`,
  key,
  name: DEFAULT_ROLE_NAMES[key],
  locked: key === LOCKED_ROLE_KEY,
  payrollEditable: false,
  permissions: [...DEFAULT_ROLE_PERMISSIONS[key]],
}));
