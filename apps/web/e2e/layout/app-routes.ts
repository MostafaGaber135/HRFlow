// Every signed-in route with a role that may open it, for checks that must hold on all screens.
import type { RoleKey } from '@hrflow/shared';
import { DRAFT_RUN_ID, PAYSLIP_ID } from '../visual/payroll-fixtures';
import { sampleRequestId } from '../visual/leave-fixtures';

export const APP_ROUTES: readonly {
  path: string;
  role: RoleKey;
  landsOn?: string;
  payroll?: true;
}[] = [
  { path: '/home', role: 'employee' },
  { path: '/leave/new', role: 'employee' },
  { path: '/requests', role: 'employee' },
  { path: '/leave/balances', role: 'employee' },
  { path: `/requests/${sampleRequestId('R-1051')}`, role: 'employee' },
  // The mocked request is not a draft, so this one also covers the way back to its page.
  {
    path: `/requests/${sampleRequestId('R-1051')}/edit`,
    role: 'employee',
    landsOn: `/requests/${sampleRequestId('R-1051')}`,
  },
  { path: '/dashboard', role: 'manager' },
  { path: '/dashboard', role: 'admin' },
  { path: '/approvals', role: 'manager' },
  { path: `/approvals/${sampleRequestId('R-1052')}`, role: 'manager' },
  { path: '/team', role: 'manager' },
  { path: '/reports', role: 'admin' },
  { path: '/reports', role: 'manager' },
  { path: '/admin/employees', role: 'admin' },
  { path: '/admin/roles', role: 'admin' },
  { path: '/admin/settings', role: 'admin' },
  { path: '/admin/audit', role: 'admin' },
  { path: '/profile', role: 'employee' },
  { path: '/admin/payroll', role: 'admin', payroll: true },
  { path: `/admin/payroll/${DRAFT_RUN_ID}`, role: 'admin', payroll: true },
  { path: '/my-month', role: 'employee' },
  { path: `/payslips/${PAYSLIP_ID}`, role: 'employee' },
];
