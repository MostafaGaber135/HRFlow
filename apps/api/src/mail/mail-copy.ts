// Every e-mail the product sends, in each language. A type that misses a language does not compile, and
// mail-copy.test.ts renders them all. Names and other values are plain text here; the layout escapes them.
import type { Locale } from '@hrflow/shared';
import type { MailContent } from './mail-content.js';

/** What each message needs to know. */
export interface MailData {
  verification: { name: string | null; code: string };
  passwordReset: { name: string | null; code: string };
  emailChangeCode: { name: string | null; code: string };
  accountExists: { name: string | null; url: string };
  welcome: { name: string; company: string; url: string };
  passwordChanged: { name: string; company: string; url: string };
  emailChanged: { name: string; company: string; newEmail: string };
  /** `validFor` is already worded, e.g. "3 days" or "3 أيام". */
  invite: { name: string; company: string; url: string; validFor: string };
  resetRequested: { name: string; company: string; url: string };
  leaveSubmitted: LeaveData & { employee: string };
  leaveApproved: LeaveData;
  /** `reason` is the reviewer's comment, already shortened; plain text, the layout escapes it. */
  leaveRejected: LeaveData & { reason: string };
  monthlyReport: { name: string; company: string; month: string; rate: string; url: string };
  attendanceReminder: { name: string; company: string; deadline: string; url: string };
}
interface LeaveData {
  name: string;
  company: string;
  leaveType: string;
  period: string;
  days: string;
  requestCode: string;
  url: string;
}
export type MailType = keyof MailData;

type Copy = { [Type in MailType]: (data: MailData[Type]) => MailContent };

const arabicLeaveFacts = (data: LeaveData) => [
  { label: 'نوع الإجازة', value: data.leaveType },
  { label: 'الفترة', value: data.period },
  { label: 'أيام العمل', value: data.days },
  { label: 'رقم الطلب', value: data.requestCode },
];
const englishLeaveFacts = (data: LeaveData) => [
  { label: 'Leave type', value: data.leaveType },
  { label: 'Period', value: data.period },
  { label: 'Working days', value: data.days },
  { label: 'Request', value: data.requestCode },
];

const ar: Copy = {
  verification: ({ name, code }) => ({
    subject: 'رمز التحقق الخاص بك في HRFlow',
    preheader: 'أدخل الرمز لتأكيد بريدك الإلكتروني.',
    title: 'أكّد بريدك الإلكتروني',
    name,
    paragraphs: ['أدخل هذا الرمز في صفحة HRFlow المفتوحة لديك لتأكيد بريدك الإلكتروني.'],
    code,
    ignore: 'إذا لم تطلب هذا الرمز، فتجاهل الرسالة ولن يُنشأ أي حساب.',
  }),
  passwordReset: ({ name, code }) => ({
    subject: 'رمز إعادة تعيين كلمة المرور في HRFlow',
    preheader: 'أدخل الرمز لاختيار كلمة مرور جديدة.',
    title: 'إعادة تعيين كلمة المرور',
    name,
    paragraphs: ['وصلنا طلب لإعادة تعيين كلمة مرور حسابك. أدخل هذا الرمز لاختيار كلمة مرور جديدة.'],
    code,
    ignore: 'إذا لم تطلب ذلك، فتجاهل الرسالة وستبقى كلمة مرورك كما هي.',
  }),
  emailChangeCode: ({ name, code }) => ({
    subject: 'أكّد بريدك الإلكتروني الجديد في HRFlow',
    preheader: 'أدخل الرمز لاستخدام هذا العنوان في حسابك.',
    title: 'تأكيد البريد الإلكتروني الجديد',
    name,
    paragraphs: ['أدخل هذا الرمز في صفحة ملفك الشخصي ليصبح هذا العنوان هو بريد حسابك.'],
    code,
    ignore: 'إذا لم تطلب ذلك، فتجاهل الرسالة ولن يتغير أي شيء.',
  }),
  accountExists: ({ name, url }) => ({
    subject: 'لديك حساب بالفعل في HRFlow',
    preheader: 'طُلب استخدام بريدك في حساب جديد، ولديك حساب بالفعل.',
    title: 'لديك حساب بالفعل',
    name,
    paragraphs: [
      'حاول شخص ما استخدام هذا البريد الإلكتروني في حساب على HRFlow، لكنه مرتبط بحساب موجود بالفعل.',
      'إذا كنت أنت من حاول، فسجّل الدخول أو أعد تعيين كلمة المرور من الرابط التالي.',
    ],
    button: { label: 'تسجيل الدخول', url },
    ignore: 'إذا لم تكن أنت، فتجاهل الرسالة. لم يتغير أي شيء في حسابك.',
  }),
  welcome: ({ name, company, url }) => ({
    subject: 'أهلًا بك في HRFlow',
    preheader: `حسابك في ${company} جاهز.`,
    title: 'أهلًا بك في HRFlow',
    name,
    paragraphs: [
      `تم تأكيد بريدك الإلكتروني وأصبح حسابك في ${company} جاهزًا.`,
      'يمكنك الآن تسجيل الحضور وطلب الإجازات ومتابعة كل شيء من مكان واحد.',
    ],
    button: { label: 'افتح HRFlow', url },
    company,
  }),
  passwordChanged: ({ name, company, url }) => ({
    subject: 'تم تغيير كلمة مرور حسابك في HRFlow',
    preheader: 'إذا لم تكن أنت من غيّرها، فأعد تعيينها الآن.',
    title: 'تم تغيير كلمة المرور',
    name,
    paragraphs: ['تم تغيير كلمة مرور حسابك للتو، وتم تسجيل الخروج من الأجهزة الأخرى.'],
    button: { label: 'لم أغيّرها: إعادة التعيين', url },
    ignore: 'إذا كنت أنت من غيّرها، فلا حاجة إلى أي إجراء.',
    company,
  }),
  emailChanged: ({ name, company, newEmail }) => ({
    subject: 'تم تغيير البريد الإلكتروني لحسابك في HRFlow',
    preheader: 'لم يعد هذا العنوان هو بريد حسابك.',
    title: 'تم تغيير البريد الإلكتروني',
    name,
    paragraphs: ['تم تغيير بريد حسابك، ولن يُستخدم هذا العنوان لتسجيل الدخول بعد الآن.'],
    facts: [{ label: 'العنوان الجديد', value: newEmail }],
    ignore: 'إذا لم تكن أنت من غيّره، فتواصل مع مدير الشركة فورًا.',
    company,
  }),
  invite: ({ name, company, url, validFor }) => ({
    subject: `دعوة من ${company} للانضمام إلى HRFlow`,
    preheader: 'أكّد بريدك واختر كلمة مرور لتفعيل حسابك.',
    title: `دعوة من ${company} إلى HRFlow`,
    name,
    paragraphs: [
      // "فريق" keeps the verb right whatever the company's name is.
      `أضافك فريق ${company} إلى HRFlow لتسجيل الحضور وطلب الإجازات.`,
      'افتح الرابط، وسنرسل إليك رمزًا لتأكيد بريدك، ثم تختار كلمة المرور الخاصة بك.',
      `هذه الدعوة صالحة لمدة ${validFor}. إذا انتهت، فاطلب من مدير الشركة إرسال دعوة جديدة.`,
    ],
    button: { label: 'تفعيل الحساب', url },
    ignore: 'إذا لم تكن تتوقع هذه الدعوة، فتجاهل الرسالة.',
    company,
  }),
  resetRequested: ({ name, company, url }) => ({
    subject: 'اختر كلمة مرور جديدة لحسابك في HRFlow',
    preheader: 'طلب مدير الشركة أن تختار كلمة مرور جديدة.',
    title: 'اختر كلمة مرور جديدة',
    name,
    paragraphs: [
      'طلب مدير الشركة أن تختار كلمة مرور جديدة.',
      'افتح الرابط، وسنرسل إليك رمزًا لتأكيد أنك صاحب الحساب. تبقى كلمة مرورك الحالية كما هي حتى تختار غيرها.',
    ],
    button: { label: 'اختيار كلمة مرور جديدة', url },
    ignore: 'إذا لم تكن تتوقع ذلك، فتجاهل الرسالة أو اسأل مدير الشركة.',
    company,
  }),
  leaveSubmitted: (data) => ({
    subject: `طلب إجازة جديد من ${data.employee}`,
    preheader: `${data.leaveType} · ${data.period}`,
    title: 'طلب إجازة ينتظر موافقتك',
    name: data.name,
    // No verb agrees with the employee's name, so it reads right for anyone.
    paragraphs: [`وصل طلب إجازة من ${data.employee}، وهو في انتظار مراجعتك.`],
    facts: arabicLeaveFacts(data),
    button: { label: 'مراجعة الطلب', url: data.url },
    company: data.company,
  }),
  leaveApproved: (data) => ({
    subject: 'تمت الموافقة على طلب إجازتك',
    preheader: `${data.leaveType} · ${data.period}`,
    title: 'تمت الموافقة على إجازتك',
    name: data.name,
    paragraphs: ['تمت الموافقة على طلب إجازتك.'],
    facts: arabicLeaveFacts(data),
    button: { label: 'عرض الطلب', url: data.url },
    company: data.company,
  }),
  leaveRejected: (data) => ({
    subject: 'لم تتم الموافقة على طلب إجازتك',
    preheader: `${data.leaveType} · ${data.period}`,
    title: 'لم تتم الموافقة على إجازتك',
    name: data.name,
    paragraphs: ['رُفض طلب إجازتك، وهذا هو السبب الذي كتبه المراجع.'],
    facts: [...arabicLeaveFacts(data), { label: 'السبب', value: data.reason }],
    button: { label: 'عرض الطلب', url: data.url },
    company: data.company,
  }),
  monthlyReport: ({ name, company, month, rate, url }) => ({
    subject: `تقرير حضور ${month} جاهز`,
    preheader: `نسبة الحضور ${rate}`,
    title: `تقرير حضور ${month}`,
    name,
    paragraphs: [`تقرير الحضور الشهري في ${company} جاهز للعرض والتصدير.`],
    facts: [{ label: 'متوسط نسبة الحضور', value: rate }],
    button: { label: 'فتح التقارير', url },
    company,
  }),
  attendanceReminder: ({ name, company, deadline, url }) => ({
    subject: 'تذكير: سجّل حضورك اليوم',
    preheader: `سجّل حضورك قبل ${deadline}.`,
    title: 'لا تنسَ تسجيل الحضور',
    name,
    paragraphs: [`لم تسجّل حضورك اليوم بعد. سجّله قبل ${deadline} حتى لا يُحسب تأخيرًا.`],
    button: { label: 'تسجيل الحضور', url },
    company,
  }),
};

const en: Copy = {
  verification: ({ name, code }) => ({
    subject: 'Your HRFlow verification code',
    preheader: 'Enter the code to confirm your email address.',
    title: 'Confirm your email address',
    name,
    paragraphs: ['Enter this code on the HRFlow page you have open to confirm your email address.'],
    code,
    ignore: "If you didn't request this code, ignore this message. No account will be created.",
  }),
  passwordReset: ({ name, code }) => ({
    subject: 'Your HRFlow password reset code',
    preheader: 'Enter the code to choose a new password.',
    title: 'Reset your password',
    name,
    paragraphs: [
      'We received a request to reset the password of your account. Enter this code to choose a new one.',
    ],
    code,
    ignore: "If you didn't request this, ignore this message. Your password stays the same.",
  }),
  emailChangeCode: ({ name, code }) => ({
    subject: 'Confirm your new HRFlow email address',
    preheader: 'Enter the code to use this address for your account.',
    title: 'Confirm your new email address',
    name,
    paragraphs: ['Enter this code on your profile page to make this the address of your account.'],
    code,
    ignore: "If you didn't request this, ignore this message. Nothing will change.",
  }),
  accountExists: ({ name, url }) => ({
    subject: 'You already have an HRFlow account',
    preheader: 'Your address was used for a new account, but you already have one.',
    title: 'You already have an account',
    name,
    paragraphs: [
      'Somebody tried to use this email address for an HRFlow account, but it already belongs to one.',
      'If it was you, sign in or reset your password from the link below.',
    ],
    button: { label: 'Sign in', url },
    ignore: "If it wasn't you, ignore this message. Nothing changed in your account.",
  }),
  welcome: ({ name, company, url }) => ({
    subject: 'Welcome to HRFlow',
    preheader: `Your account at ${company} is ready.`,
    title: 'Welcome to HRFlow',
    name,
    paragraphs: [
      `Your email address is confirmed and your account at ${company} is ready.`,
      'You can now check in, request leave and follow everything in one place.',
    ],
    button: { label: 'Open HRFlow', url },
    company,
  }),
  passwordChanged: ({ name, company, url }) => ({
    subject: 'Your HRFlow password was changed',
    preheader: "If this wasn't you, reset it now.",
    title: 'Your password was changed',
    name,
    paragraphs: [
      'The password of your account was just changed, and other devices were signed out.',
    ],
    button: { label: "It wasn't me: reset it", url },
    ignore: 'If you changed it yourself, there is nothing to do.',
    company,
  }),
  emailChanged: ({ name, company, newEmail }) => ({
    subject: 'Your HRFlow email address was changed',
    preheader: 'This is no longer the address of your account.',
    title: 'Your email address was changed',
    name,
    paragraphs: [
      'The address of your account was changed. This one no longer works for signing in.',
    ],
    facts: [{ label: 'New address', value: newEmail }],
    ignore: "If it wasn't you, contact your company admin right away.",
    company,
  }),
  invite: ({ name, company, url, validFor }) => ({
    subject: `${company} invited you to HRFlow`,
    preheader: 'Confirm your email and choose a password to activate your account.',
    title: `${company} invited you to HRFlow`,
    name,
    paragraphs: [
      `${company} added you to HRFlow for attendance and leave requests.`,
      'Open the link, confirm your email with the code we send you, then choose your own password.',
      `This invite is valid for ${validFor}. If it runs out, ask your company admin to send a new one.`,
    ],
    button: { label: 'Activate your account', url },
    ignore: 'If you did not expect this invitation, ignore this message.',
    company,
  }),
  resetRequested: ({ name, company, url }) => ({
    subject: 'Choose a new HRFlow password',
    preheader: 'Your company admin asked you to choose a new password.',
    title: 'Choose a new password',
    name,
    paragraphs: [
      'Your company admin asked you to choose a new password.',
      'Open the link and confirm it is you with the code we send. Your current password keeps working until you choose another.',
    ],
    button: { label: 'Choose a new password', url },
    ignore: 'If you did not expect this, ignore this message or ask your admin.',
    company,
  }),
  leaveSubmitted: (data) => ({
    subject: `New leave request from ${data.employee}`,
    preheader: `${data.leaveType} · ${data.period}`,
    title: 'A leave request is waiting for you',
    name: data.name,
    paragraphs: [`${data.employee} sent a leave request that needs your review.`],
    facts: englishLeaveFacts(data),
    button: { label: 'Review the request', url: data.url },
    company: data.company,
  }),
  leaveApproved: (data) => ({
    subject: 'Your leave request was approved',
    preheader: `${data.leaveType} · ${data.period}`,
    title: 'Your leave was approved',
    name: data.name,
    paragraphs: ['Your leave request was approved.'],
    facts: englishLeaveFacts(data),
    button: { label: 'View the request', url: data.url },
    company: data.company,
  }),
  leaveRejected: (data) => ({
    subject: 'Your leave request was not approved',
    preheader: `${data.leaveType} · ${data.period}`,
    title: 'Your leave was not approved',
    name: data.name,
    paragraphs: ['Your leave request was rejected. This is the reason the reviewer gave.'],
    facts: [...englishLeaveFacts(data), { label: 'Reason', value: data.reason }],
    button: { label: 'View the request', url: data.url },
    company: data.company,
  }),
  monthlyReport: ({ name, company, month, rate, url }) => ({
    subject: `The attendance report for ${month} is ready`,
    preheader: `Attendance rate ${rate}`,
    title: `Attendance report for ${month}`,
    name,
    paragraphs: [`The monthly attendance report of ${company} is ready to view and export.`],
    facts: [{ label: 'Average attendance rate', value: rate }],
    button: { label: 'Open reports', url },
    company,
  }),
  attendanceReminder: ({ name, company, deadline, url }) => ({
    subject: 'Reminder: check in for today',
    preheader: `Check in before ${deadline}.`,
    title: "Don't forget to check in",
    name,
    paragraphs: [
      `You have not checked in today. Check in before ${deadline} to avoid being marked late.`,
    ],
    button: { label: 'Check in', url },
    company,
  }),
};

const COPY: Record<Locale, Copy> = { ar, en };
export const MAIL_TYPES = Object.keys(en) as MailType[];

export function mailContent<Type extends MailType>(
  type: Type,
  locale: Locale,
  data: MailData[Type],
): MailContent {
  return COPY[locale][type](data);
}
