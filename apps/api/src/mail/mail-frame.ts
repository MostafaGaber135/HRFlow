// The frame settings every e-mail shares, from the environment: optional logo picture, help address and, for
// notifications, the link to their switches. Kept apart so tools and tests render mail exactly as the API does.
import type { Environment } from '../config/environment.js';
import type { MailType } from './mail-copy.js';
import type { MailFrame } from './mail-layout.js';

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

export type FrameEnvironment = Pick<
  Environment,
  'WEB_APP_URL' | 'MAIL_LOGO_URL' | 'MAIL_SUPPORT_ADDRESS' | 'MAIL_REPLY_TO'
>;

/** The footer says whether replies are read, but never shows the reply address: it is the Reply-To header's. */
export function mailFrame(environment: FrameEnvironment, type?: MailType): MailFrame {
  const notification = type !== undefined && NOTIFICATION_MAIL_TYPES.has(type);
  const { WEB_APP_URL, MAIL_LOGO_URL, MAIL_SUPPORT_ADDRESS, MAIL_REPLY_TO } = environment;
  return {
    ...(MAIL_REPLY_TO ? { repliesRead: true } : {}),
    ...(MAIL_LOGO_URL ? { logoUrl: MAIL_LOGO_URL } : {}),
    ...(MAIL_SUPPORT_ADDRESS ? { supportAddress: MAIL_SUPPORT_ADDRESS } : {}),
    ...(notification ? { settingsUrl: new URL(NOTIFICATION_SETTINGS_PATH, WEB_APP_URL).href } : {}),
  };
}
