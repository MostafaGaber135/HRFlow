// Made-up values for every kind of e-mail, in both languages: used by `pnpm mail:preview` and by the mail tests.
import type { Locale } from '@hrflow/shared';
import type { MailData } from '../src/mail/mail-copy.js';

export const SAMPLE_CODE = '482913';
const REASON_AR = 'يتزامن مع موعد تسليم المشروع، فاختر أسبوعًا آخر من فضلك.';
const REASON_EN = 'It overlaps the project hand-over. Please pick another week.';
/** Shaped like a real invite token (43 characters) but made up. */
const SAMPLE_INVITE_TOKEN = 'sample-invite-token-sample-invite-token-sam';

/** The mails that carry a one-time code. */
function codeSamples(name: string) {
  return {
    verification: { name, code: SAMPLE_CODE },
    passwordReset: { name, code: SAMPLE_CODE },
    emailChangeCode: { name, code: SAMPLE_CODE },
    stepUpCode: { name, code: SAMPLE_CODE, action: 'sign_out_others' as const },
  };
}

type SampleArguments = [
  arabic: boolean,
  person: { name: string; company: string },
  page: (path: string) => string,
];
const sampleTime = (arabic: boolean) =>
  arabic ? '17 ديسمبر 2026، 21:05 (Africa/Cairo)' : '17 December 2026, 21:05 (Africa/Cairo)';

/** The notices about a changed address, role or owner. */
function accountSamples(...[arabic, person, page]: SampleArguments) {
  const time = sampleTime(arabic);
  return {
    emailChanged: {
      ...person,
      newEmail: 'mona.new@example.test',
      isAdmin: true,
      url: page('/forgot-password'),
    },
    ownershipChanged: {
      ...person,
      received: true,
      otherName: arabic ? 'هدى فتحي' : 'Hoda Fathy',
      time,
      url: page('/login'),
    },
    roleChanged: {
      ...person,
      change: 'adminAdded' as const,
      formerRole: arabic ? 'موظف' : 'Employee',
      role: arabic ? 'مدير الشركة' : 'Company Admin',
      time,
      url: page('/login'),
    },
  };
}

/** The alerts about sign-ins and devices. */
function securitySamples(...[arabic, person, page]: SampleArguments) {
  const time = sampleTime(arabic);
  return {
    newSignIn: {
      ...person,
      device: arabic ? 'Chrome على Windows' : 'Chrome on Windows',
      time,
      url: page(`/not-me#${SAMPLE_INVITE_TOKEN}`),
    },
    sessionsEnded: {
      ...person,
      device: arabic ? 'Safari على iPhone' : 'Safari on iPhone',
      time,
      url: page('/forgot-password#mona%40example.test'),
    },
  };
}

export function mailSamples(locale: Locale, webAppUrl: string): MailData {
  const arabic = locale === 'ar';
  const name = arabic ? 'منى إبراهيم' : 'Mona Ibrahim';
  const company = arabic ? 'شركة النيل' : 'Nile Company';
  const page = (path: string) => new URL(path, webAppUrl).href;
  const person = { name, company };
  const leave = {
    ...person,
    leaveType: arabic ? 'إجازة سنوية' : 'Annual leave',
    period: arabic ? '20 ديسمبر 2026 – 22 ديسمبر 2026' : '20 Dec 2026 – 22 Dec 2026',
    days: arabic ? '3 أيام' : '3 days',
    requestCode: 'LR-1042',
    url: page('/requests'),
  };
  return {
    ...codeSamples(name),
    addAttempt: { name },
    accountExists: { name, url: page('/login') },
    ...securitySamples(arabic, person, page),
    ...accountSamples(arabic, person, page),
    welcome: { ...person, url: page('/login') },
    passwordChanged: { ...person, url: page('/forgot-password#mona%40example.test') },
    invite: { ...person, url: page(`/accept-invite#${SAMPLE_INVITE_TOKEN}`), validFor: leave.days },
    resetRequested: { ...person, url: page('/forgot-password#mona%40example.test') },
    leaveSubmitted: {
      ...leave,
      employee: arabic ? 'عمر فاروق' : 'Omar Farouk',
      url: page('/approvals'),
    },
    leaveApproved: leave,
    leaveRejected: { ...leave, reason: arabic ? REASON_AR : REASON_EN },
    monthlyReport: {
      ...person,
      month: arabic ? 'نوفمبر 2026' : 'November 2026',
      rate: '96%',
      url: page('/reports'),
    },
    attendanceReminder: { ...person, deadline: '09:15', url: page('/home') },
  };
}
