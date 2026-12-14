// Prototype data the screen comparisons sign in as: the three sample people of docs/design (HRFlowApp
// `ME`), their bell counts, and a mocked /api so screens render without a backend or a real account.
import {
  DEFAULT_ROLE_NAMES,
  DEFAULT_ROLE_PERMISSIONS,
  type RoleKey,
  type Session,
} from '@hrflow/shared';
import { SAMPLE_EMPLOYEE_LIST, SAMPLE_FORM_OPTIONS } from './employee-fixtures';
import { SAMPLE_ROLES } from './sample-roles';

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
    id: '00000000-0000-4000-8000-0000000000e1',
    email: 'ahmed.mohamed@nile-tech.example',
    name: { ar: 'أحمد محمد', en: 'Ahmed Mohamed' },
    unread: 1,
  },
  manager: {
    id: '00000000-0000-4000-8000-0000000000e2',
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

function sessionFor(role: RoleKey): Session {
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
    },
  };
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

/** Signed out (role undefined) or signed in as the prototype's sample person for `role`. */
export async function mockApi(page: Page, role?: RoleKey): Promise<void> {
  // Match the path prefix, not a glob: Vite serves source modules such as src/features/auth/api/*.ts.
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/refresh') {
        return role
          ? json(route, 200, sessionFor(role))
          : json(route, 401, { error: 'Sign in to continue.', code: 'UNAUTHENTICATED' });
      }
      if (path === '/api/notifications/unread-count' && role)
        return json(route, 200, { unread: PEOPLE[role].unread });
      if (path === '/api/roles' && role === 'admin') return json(route, 200, SAMPLE_ROLES);
      if (path === '/api/employees' && role === 'admin')
        return json(route, 200, SAMPLE_EMPLOYEE_LIST);
      if (path === '/api/employees/form-options' && role === 'admin')
        return json(route, 200, SAMPLE_FORM_OPTIONS);
      return json(route, 404, { error: 'Not found.', code: 'NOT_FOUND' });
    },
  );
}

/** The prototype's sign-in screen shows Ahmed's email and an 11-character password, masked. */
export const SIGN_IN_SAMPLE = { email: PEOPLE.employee.email, maskedPasswordLength: 11 };
