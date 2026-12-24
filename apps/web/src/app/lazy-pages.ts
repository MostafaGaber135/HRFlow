// Every page and the signed-in shell as separate downloads, so opening the app loads only what is on screen.
// The router preloads a page when its link is hovered or focused.
import { lazyRouteComponent } from '@tanstack/react-router';

export const SignInPage = lazyRouteComponent(
  () => import('@/features/auth/pages/sign-in-page'),
  'SignInPage',
);
export const SignUpPage = lazyRouteComponent(
  () => import('@/features/auth/pages/sign-up-page'),
  'SignUpPage',
);
export const PasswordByCodePage = lazyRouteComponent(
  () => import('@/features/auth/pages/password-by-code-page'),
  'PasswordByCodePage',
);
export const NotMePage = lazyRouteComponent(
  () => import('@/features/auth/pages/not-me-page'),
  'NotMePage',
);
export const LegalPage = lazyRouteComponent(
  () => import('@/features/legal/pages/legal-page'),
  'LegalPage',
);
export const AppShell = lazyRouteComponent(
  () => import('@/features/shell/components/app-shell'),
  'AppShell',
);
export const HomePage = lazyRouteComponent(
  () => import('@/features/attendance/pages/home-page'),
  'HomePage',
);
export const NewLeavePage = lazyRouteComponent(
  () => import('@/features/leave/pages/new-leave-page'),
  'NewLeavePage',
);
export const EditLeavePage = lazyRouteComponent(
  () => import('@/features/leave/pages/new-leave-page'),
  'EditLeavePage',
);
export const MyRequestsPage = lazyRouteComponent(
  () => import('@/features/leave/pages/my-requests-page'),
  'MyRequestsPage',
);
export const MyBalancesPage = lazyRouteComponent(
  () => import('@/features/leave/pages/my-balances-page'),
  'MyBalancesPage',
);
export const RequestDetailPage = lazyRouteComponent(
  () => import('@/features/leave/pages/request-detail-page'),
  'RequestDetailPage',
);
export const DashboardPage = lazyRouteComponent(
  () => import('@/features/dashboard/pages/dashboard-page'),
  'DashboardPage',
);
export const ApprovalsPage = lazyRouteComponent(
  () => import('@/features/leave/pages/approvals-page'),
  'ApprovalsPage',
);
export const TeamAttendancePage = lazyRouteComponent(
  () => import('@/features/attendance/pages/team-attendance-page'),
  'TeamAttendancePage',
);
export const ReportsPage = lazyRouteComponent(
  () => import('@/features/reports/pages/reports-page'),
  'ReportsPage',
);
export const EmployeesPage = lazyRouteComponent(
  () => import('@/features/employees/pages/employees-page'),
  'EmployeesPage',
);
export const RolesPermissionsPage = lazyRouteComponent(
  () => import('@/features/roles/pages/roles-permissions-page'),
  'RolesPermissionsPage',
);
export const ProfilePage = lazyRouteComponent(
  () => import('@/features/profile/pages/profile-page'),
  'ProfilePage',
);
export const PayrollPage = lazyRouteComponent(
  () => import('@/features/payroll/pages/payroll-page'),
  'PayrollPage',
);
export const PayrollRunPage = lazyRouteComponent(
  () => import('@/features/payroll/pages/payroll-run-page'),
  'PayrollRunPage',
);
export const MyMonthPage = lazyRouteComponent(
  () => import('@/features/payroll/pages/my-month-page'),
  'MyMonthPage',
);
export const PayslipPage = lazyRouteComponent(
  () => import('@/features/payroll/pages/payslip-page'),
  'PayslipPage',
);
export const CompanySettingsPage = lazyRouteComponent(
  () => import('@/features/settings/pages/company-settings-page'),
  'CompanySettingsPage',
);
export const AuditPage = lazyRouteComponent(
  () => import('@/features/audit/pages/audit-page'),
  'AuditPage',
);
