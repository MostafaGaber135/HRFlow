// Mocked answers of the profile page: the person's details, devices, picture, and their changes. Any password
// but WRONG_PASSWORD is the right one.
import { Buffer } from 'node:buffer';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type ActiveSession,
  type Profile,
  type ProfileInput,
  type Session,
} from '@hrflow/shared';
import type { Route } from '@playwright/test';
import { PNG } from 'pngjs';
import { CHALLENGE, SAMPLE_CODE } from './account-fixtures';

export const WRONG_PASSWORD = 'not-my-password';

const PICTURE_SIZE = 64;

/** A drawing in two flat colours, wider than high, so a crop has something to move. */
export function samplePicture(width = PICTURE_SIZE, height = PICTURE_SIZE): Buffer {
  const picture = new PNG({ width, height });
  for (let index = 0; index < width * height; index += 1) {
    const upper = index < (width * height) / 2;
    picture.data.set(upper ? [94, 160, 200, 255] : [60, 110, 90, 255], index * 4);
  }
  return PNG.sync.write(picture);
}

const SESSIONS: ActiveSession[] = [
  {
    id: '00000000-0000-4000-8000-0000000000a1',
    device: { browser: 'Chrome', system: 'Windows', phone: false },
    current: true,
    startedAt: '2026-12-14T06:40:00.000Z',
    lastUsedAt: '2026-12-14T06:52:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-0000000000a2',
    device: { browser: 'Safari', system: 'iPhone', phone: true },
    current: false,
    startedAt: '2026-12-10T08:00:00.000Z',
    lastUsedAt: '2026-12-13T15:20:00.000Z',
  },
];

function profileOf({ user }: Session, hasAvatar: boolean): Profile {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: '+201000000005',
    locale: user.locale,
    hasAvatar,
    notifications: DEFAULT_NOTIFICATION_PREFERENCES,
    employment: {
      employeeNumber: 'EMP-0007',
      jobTitle: 'Software engineer',
      role: user.role.name,
      department: { ar: 'تطوير البرمجيات', en: 'Engineering' },
      manager: { ar: 'سارة علي', en: 'Sara Ali' },
      joinedOn: '2023-03-01',
    },
  };
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

function refusesPassword(route: Route): boolean {
  const body = route.request().postDataJSON() as { currentPassword?: string };
  return body.currentPassword === WRONG_PASSWORD;
}

function changeResponse(route: Route, path: string, session: Session) {
  if (path === '/api/me/email/verify') {
    const { code } = route.request().postDataJSON() as { code: string };
    return code === SAMPLE_CODE
      ? route.fulfill({ status: 204 })
      : json(route, 422, { error: 'Wrong code.', code: 'OTP_INVALID' });
  }
  if (path !== '/api/me/email' && path !== '/api/auth/password/change') return undefined;
  if (refusesPassword(route))
    return json(route, 422, { error: 'Wrong password.', code: 'WRONG_PASSWORD' });
  return path === '/api/me/email' ? json(route, 202, CHALLENGE) : json(route, 200, session);
}

export function profileResponse(
  route: Route,
  path: string,
  session: Session,
  withPicture: boolean,
) {
  const { id } = session.user;
  if (path === '/api/avatars')
    return json(route, 200, { versions: withPicture ? { [id]: 'v1' } : {} });
  if (path.startsWith('/api/avatars/'))
    return route.fulfill({ status: 200, contentType: 'image/png', body: samplePicture() });
  if (path === '/api/me/preferences' || path === '/api/me/avatar')
    return route.fulfill({ status: 204 });
  if (path === '/api/me') {
    const profile = profileOf(session, withPicture);
    if (route.request().method() === 'GET') return json(route, 200, profile);
    const { nameAr, nameEn, phone } = route.request().postDataJSON() as ProfileInput;
    return json(route, 200, { ...profile, name: { ar: nameAr, en: nameEn }, phone });
  }
  if (path === '/api/auth/sessions') return json(route, 200, { items: SESSIONS });
  if (path === '/api/auth/step-up')
    return refusesPassword(route)
      ? json(route, 422, { error: 'Wrong password.', code: 'WRONG_PASSWORD' })
      : json(route, 202, CHALLENGE);
  if (path === '/api/auth/sessions/sign-out-others') return json(route, 200, session);
  if (/^\/api\/auth\/sessions\/[^/]+\/sign-out$/.test(path)) return route.fulfill({ status: 204 });
  return changeResponse(route, path, session);
}
