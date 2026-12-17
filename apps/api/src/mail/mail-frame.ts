// The frame settings every e-mail shares, from the environment: logo address, support address and, for
// notifications, the link to their switches. Kept apart so tools and tests render mail exactly as the API does.
import type { Environment } from '../config/environment.js';
import type { MailType } from './mail-copy.js';
import type { MailFrame } from './mail-layout.js';

export const LOGO_PATH = '/email/logo.png';
/** The notification switches on the profile page. */
export const NOTIFICATION_SETTINGS_PATH = '/profile#notifications';

/** Mails a person can switch off on the profile page; they carry the link to those switches. */
export const NOTIFICATION_MAIL_TYPES: ReadonlySet<MailType> = new Set<MailType>([
  'leaveSubmitted',
  'leaveApproved',
  'leaveRejected',
  'monthlyReport',
  'attendanceReminder',
]);

type FrameEnvironment = Pick<Environment, 'WEB_APP_URL' | 'APP_PUBLIC_URL' | 'MAIL_REPLY_TO'>;

export function mailFrame(environment: FrameEnvironment, type?: MailType): MailFrame {
  const notification = type !== undefined && NOTIFICATION_MAIL_TYPES.has(type);
  const { WEB_APP_URL, APP_PUBLIC_URL, MAIL_REPLY_TO } = environment;
  return {
    logoUrl: new URL(LOGO_PATH, APP_PUBLIC_URL ?? WEB_APP_URL).href,
    supportAddress: MAIL_REPLY_TO,
    ...(notification ? { settingsUrl: new URL(NOTIFICATION_SETTINGS_PATH, WEB_APP_URL).href } : {}),
  };
}
