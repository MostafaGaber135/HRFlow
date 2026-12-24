// Prototype data the screen comparisons sign in as: the three sample people of docs/design (HRFlowApp
// `ME`), their bell counts, and a mocked /api so screens render without a backend or a real account.
import {
  DEFAULT_ROLE_NAMES,
  DEFAULT_ROLE_PERMISSIONS,
  PAYROLL_PERMISSIONS,
  type DemoSignInInput,
  type RoleKey,
  type Session,
} from '@hrflow/shared';
import {
  AHMED_LEAVE,
  COMPANY_ATTENDANCE,
  SARA_TEAM,
  ahmedMonth,
  summaryOf,
  todayAttendance,
} from './attendance-fixtures';
import { SAMPLE_AUDIT_ACTORS, sampleAudit } from './audit-fixtures';
import { codeFlowResponse } from './account-fixtures';
import {
  AHMED_BALANCES,
  SAMPLE_UPCOMING_HOLIDAYS,
  sampleHolidays,
  sampleLeaveBalanceReport,
} from './holiday-fixtures';
import {
  SAMPLE_DEPARTMENT_ROWS,
  SAMPLE_EMPLOYEE_LIST,
  SAMPLE_FORM_OPTIONS,
  SAMPLE_LEAVE_ACCOUNT,
  SAMPLE_SENSITIVE,
  sampleEmployeeId,
} from './employee-fixtures';
import {
  AHMED_FORM_OPTIONS,
  ahmedRequests,
  requestDetail,
  saraApprovals,
  type SampleLocale,
} from './leave-fixtures';
import { sampleNotifications } from './notification-fixtures';
import { payrollResponse } from './payroll-fixtures';
import { profileResponse } from './profile-fixtures';
import { sampleReport } from './report-fixtures';
import { SAMPLE_ROLES } from './sample-roles';
import { SAMPLE_SETTINGS, mockMapTiles } from './settings-fixtures';

export { SAMPLE_ROLES };
import type { Page, Route } from '@playwright/test';

const COMPANY = {
  id: '00000000-0000-4000-8000-000000000001',
  name: { ar: 'شركة النيل للحلول التقنية', en: 'Nile Tech Solutions' },
};

interface SamplePerson {
  id: string;
  email: string;
  name: { ar: string; en: string };
  unread: number;
}

/** Bell counts are what the prototype shows for each person on its screens. */
const PEOPLE: Record<RoleKey, SamplePerson> = {
  employee: {
    id: sampleEmployeeId('e1'),
    email: 'ahmed.mohamed@nile-tech.example',
    name: { ar: 'أحمد محمد', en: 'Ahmed Mohamed' },
    unread: 1,
  },
  manager: {
    id: sampleEmployeeId('e2'),
    email: 'sara.ali@nile-tech.example',
    name: { ar: 'سارة علي', en: 'Sara Ali' },
    unread: 3,
  },
  admin: {
    id: '00000000-0000-4000-8000-0000000000e8',
    email: 'hoda.fathy@nile-tech.example',
    name: { ar: 'هدى فتحي', en: 'Hoda Fathy' },
    unread: 1,
  },
};

/** The id of the person signed in as `role` in the mocked session. */
export function sessionUserId(role: RoleKey): string {
  return PEOPLE[role].id;
}

export function sessionFor(role: RoleKey): Session {
  const person = PEOPLE[role];
  return {
    accessToken: 'visual-test-access-token',
    expiresIn: 900,
    user: {
      id: person.id,
      email: person.email,
      name: person.name,
      role: { key: role, name: DEFAULT_ROLE_NAMES[role] },
      permissions: [...DEFAULT_ROLE_PERMISSIONS[role]],
      company: COMPANY,
      // Nothing saved yet, so every picture keeps the language it asks for.
      locale: null,
    },
  };
}

/** A visitor of the public demo, or the same person as usual. */
function asVisitor(session: Session, demo: boolean): Session {
  return demo ? { ...session, user: { ...session.user, demo: true } } : session;
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

/** Variations of the demo morning: Ahmed already checked in (screen 04), and the team table's states. */
export interface MockScenario {
  /** The server is the public demo, and whoever is signed in is a visitor. */
  demo?: boolean;
  /** The admin is the owner, who sees payroll. */
  payroll?: boolean;
  checkedIn?: boolean;
  dayOff?: 'weekend';
  team?: 'data' | 'loading' | 'empty' | 'error';
  notifications?: 'data' | 'empty';
  /** The signed-in person has a picture. */
  picture?: boolean;
  /** The language people wrote their reasons and comments in. */
  locale?: SampleLocale;
  /** Changes every answer before it is sent, e.g. to very long names. */
  reshape?: (body: unknown) => unknown;
}

function attendanceResponse(route: Route, path: string, role: RoleKey, scenario: MockScenario) {
  const checkedIn = scenario.checkedIn ?? false;
  const dayOff = scenario.dayOff ?? null;
  if (path === '/api/attendance/today')
    return json(route, 200, { ...todayAttendance(checkedIn), dayOff });
  if (path === '/api/attendance/month') {
    const month = new URL(route.request().url()).searchParams.get('month') ?? '2026-12';
    return json(route, 200, ahmedMonth(month, checkedIn));
  }
  if (path === '/api/leave/overview') return json(route, 200, AHMED_LEAVE);
  const team = role === 'admin' ? COMPANY_ATTENDANCE : SARA_TEAM;
  if (path === '/api/attendance/summary' && role !== 'employee')
    return json(route, 200, summaryOf(team));
  if (path !== '/api/attendance/team' || role === 'employee') return undefined;
  const state = scenario.team ?? 'data';
  if (state === 'loading') return new Promise<void>(() => undefined);
  if (state === 'error')
    return json(route, 500, { error: 'Something went wrong.', code: 'INTERNAL' });
  return json(route, 200, state === 'empty' ? { ...team, items: [] } : team);
}

const REQUEST_PATH = /^\/api\/leave\/requests\/([0-9a-f-]{36})$/;
const ATTACHMENT_PATH = /^\/api\/leave\/requests\/[0-9a-f-]{36}\/attachment$/;
/** The smallest PDF a browser opens: one empty page. */
export const SAMPLE_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

function leaveResponse(route: Route, path: string, role: RoleKey, locale: SampleLocale) {
  if (route.request().method() !== 'GET') return undefined;
  if (path === '/api/leave/requests/form-options') return json(route, 200, AHMED_FORM_OPTIONS);
  if (ATTACHMENT_PATH.test(path))
    return route.fulfill({
      status: 200,
      body: SAMPLE_PDF,
      headers: { 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff' },
    });
  if (path === '/api/leave/requests') {
    const status = new URL(route.request().url()).searchParams.get('status');
    return json(route, 200, ahmedRequests(status));
  }
  const id = REQUEST_PATH.exec(path)?.[1];
  const detail = id ? requestDetail(id, role, locale) : undefined;
  if (detail) return json(route, 200, detail);
  if (role === 'employee') return undefined;
  const approvals = saraApprovals(locale);
  if (path === '/api/leave/approvals') return json(route, 200, approvals);
  if (path === '/api/leave/approvals/count') return json(route, 200, { pending: approvals.total });
  return undefined;
}

/** The holiday calendar everyone reads, My balances, and the leave balances report (HR: company, manager: team). */
function holidayResponse(route: Route, path: string, role: RoleKey) {
  if (route.request().method() !== 'GET') return undefined;
  const query = new URL(route.request().url()).searchParams;
  if (path === '/api/holidays') return json(route, 200, sampleHolidays(Number(query.get('year'))));
  if (path === '/api/holidays/upcoming') return json(route, 200, SAMPLE_UPCOMING_HOLIDAYS);
  if (path === '/api/leave/balances') return json(route, 200, AHMED_BALANCES);
  if (path !== '/api/reports/leave-balances' || role === 'employee') return undefined;
  const report = sampleLeaveBalanceReport(role === 'admin' ? 'company' : 'team');
  if (query.get('toSettleOnly') !== 'true') return json(route, 200, report);
  return json(route, 200, { ...report, rows: report.rows.filter((row) => row.toSettleDays > 0) });
}

function notificationResponse(route: Route, path: string, role: RoleKey, scenario: MockScenario) {
  const empty = scenario.notifications === 'empty';
  if (path === '/api/notifications/unread-count')
    return json(route, 200, { unread: empty ? 0 : PEOPLE[role].unread });
  if (path === '/api/notifications' && route.request().method() === 'GET')
    return json(route, 200, empty ? { items: [] } : sampleNotifications(role));
  return undefined;
}

function administrationResponse(route: Route, path: string, role: RoleKey, owner: boolean) {
  if (path === '/api/reports/attendance' && role !== 'employee') {
    const range = new URL(route.request().url()).searchParams.get('range');
    return json(route, 200, sampleReport(Number(range)));
  }
  if (role !== 'admin') return undefined;
  if (path === '/api/company/settings') return json(route, 200, SAMPLE_SETTINGS);
  if (path === '/api/audit')
    return json(route, 200, sampleAudit(new URL(route.request().url()).searchParams));
  if (path === '/api/audit/actors') return json(route, 200, SAMPLE_AUDIT_ACTORS);
  if (path === '/api/roles')
    return json(
      route,
      200,
      SAMPLE_ROLES.map((sample) => ({ ...sample, payrollEditable: owner && sample.locked })),
    );
  if (path === '/api/employees') return json(route, 200, SAMPLE_EMPLOYEE_LIST);
  if (path === '/api/employees/form-options') return json(route, 200, SAMPLE_FORM_OPTIONS);
  if (path === '/api/departments') return json(route, 200, SAMPLE_DEPARTMENT_ROWS);
  if (/^\/api\/employees\/[^/]+\/sensitive$/.test(path)) return json(route, 200, SAMPLE_SENSITIVE);
  if (/^\/api\/employees\/[^/]+\/leave-account$/.test(path))
    return json(route, 200, SAMPLE_LEAVE_ACCOUNT);
  return undefined;
}

/** The same route, whose JSON answers go through `reshape`. */
function reshaped(route: Route, reshape: (body: unknown) => unknown): Route {
  const fulfill: Route['fulfill'] = (options) =>
    typeof options?.body === 'string' && options.contentType === 'application/json'
      ? route.fulfill({ ...options, body: JSON.stringify(reshape(JSON.parse(options.body))) })
      : route.fulfill(options);
  return new Proxy(route, {
    get: (target, key) => {
      if (key === 'fulfill') return fulfill;
      const value: unknown = Reflect.get(target, key);
      return typeof value === 'function' ? (value.bind(target) as unknown) : value;
    },
  });
}

/** Signed out (role undefined) or signed in as the prototype's sample person for `role`. */
export async function mockApi(
  page: Page,
  role?: RoleKey,
  scenario: MockScenario = {},
): Promise<void> {
  await mockMapTiles(page);
  const demo = scenario.demo ?? false;
  // The demo's one-click sign-in and its exit change who is signed in while the page is open.
  let current = role;
  const session = (person: RoleKey) => {
    const signedIn = asVisitor(sessionFor(person), demo);
    if (scenario.payroll && person === 'admin')
      signedIn.user.permissions.push(...PAYROLL_PERMISSIONS);
    return signedIn;
  };
  // Match the path prefix, not a glob: Vite serves source modules such as src/features/auth/api/*.ts.
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (original) => {
      const route = scenario.reshape ? reshaped(original, scenario.reshape) : original;
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/refresh') {
        return current
          ? json(route, 200, session(current))
          : json(route, 401, { error: 'Sign in to continue.', code: 'UNAUTHENTICATED' });
      }
      if (path === '/api/demo') return json(route, 200, { enabled: demo });
      if (demo && path === '/api/demo/sign-in') {
        const asked = (route.request().postDataJSON() as DemoSignInInput).role;
        current = asked === 'owner' ? 'admin' : asked;
        return json(route, 200, session(current));
      }
      if (demo && path === '/api/auth/sign-out') {
        current = undefined;
        return route.fulfill({ status: 204 });
      }
      const codeFlow = codeFlowResponse(route, path, session(current ?? 'admin'));
      if (codeFlow) return codeFlow;
      if (path === '/api/me/preferences') return route.fulfill({ status: 204 });
      const person = current;
      if (!person) return json(route, 404, { error: 'Not found.', code: 'NOT_FOUND' });
      const reply =
        profileResponse(route, path, session(person), scenario.picture ?? false) ??
        notificationResponse(route, path, person, scenario) ??
        holidayResponse(route, path, person) ??
        attendanceResponse(route, path, person, scenario) ??
        leaveResponse(route, path, person, scenario.locale ?? 'en') ??
        administrationResponse(route, path, person, scenario.payroll === true) ??
        payrollResponse(route, scenario.payroll === true && person === 'admin');
      if (reply) return reply;
      return json(route, 404, { error: 'Not found.', code: 'NOT_FOUND' });
    },
  );
}

/** The prototype's sign-in screen shows Ahmed's email and an 11-character password, masked. */
export const SIGN_IN_SAMPLE = { email: PEOPLE.employee.email, maskedPasswordLength: 11 };
