// The two account e-mails, invite and password reset, as text and simple HTML. Each message is written in Arabic
// and then in English: the server does not know which language the person reads.
import type { MailMessage } from './mail-transport.js';

export type LinkPurpose = 'invite' | 'reset';

interface Copy {
  heading: string;
  body: string;
  button: string;
  validity: string;
  ignore: string;
}

interface MailDetails {
  purpose: LinkPurpose;
  to: string;
  link: string;
  person: { ar: string; en: string };
  company: { ar: string; en: string };
}

const SUBJECT: Record<LinkPurpose, string> = {
  invite: 'دعوة للانضمام إلى HRFlow | You are invited to HRFlow',
  reset: 'إعادة تعيين كلمة مرور HRFlow | Reset your HRFlow password',
};

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

function inviteCopy({ person, company }: MailDetails): { ar: Copy; en: Copy } {
  return {
    ar: {
      heading: `مرحبًا ${person.ar}`,
      body: `أضافتك شركة ${company.ar} إلى HRFlow لتسجيل الحضور وطلب الإجازات. اختر كلمة مرور لتفعيل حسابك.`,
      button: 'اختيار كلمة المرور',
      validity: 'الرابط صالح لمدة 3 أيام ويُستخدم مرة واحدة.',
      ignore: 'إذا لم تكن تتوقع هذه الدعوة، فتجاهل هذه الرسالة.',
    },
    en: {
      heading: `Hello ${person.en}`,
      body: `${company.en} added you to HRFlow for attendance and leave requests. Choose a password to activate your account.`,
      button: 'Choose a password',
      validity: 'The link works once and expires in 3 days.',
      ignore: 'If you did not expect this invitation, ignore this message.',
    },
  };
}

function resetCopy({ person }: MailDetails): { ar: Copy; en: Copy } {
  return {
    ar: {
      heading: `مرحبًا ${person.ar}`,
      body: 'وصلنا طلب لإعادة تعيين كلمة مرور حسابك في HRFlow.',
      button: 'تعيين كلمة مرور جديدة',
      validity: 'الرابط صالح لمدة ساعة واحدة ويُستخدم مرة واحدة.',
      ignore: 'إذا لم تطلب ذلك، فتجاهل هذه الرسالة وستبقى كلمة مرورك كما هي.',
    },
    en: {
      heading: `Hello ${person.en}`,
      body: 'We received a request to reset the password of your HRFlow account.',
      button: 'Set a new password',
      validity: 'The link works once and expires in 1 hour.',
      ignore: 'If you did not ask for this, ignore this message. Your password stays the same.',
    },
  };
}

/** Mail programs do not load the app's tokens; these are the light theme's values. */
const COLORS = {
  page: '#F6F7FB',
  card: '#ffffff',
  ink: '#0F172A',
  muted: '#52607A',
  primary: '#4338ca',
};

function section(copy: Copy, link: string, direction: 'rtl' | 'ltr'): string {
  return `<div dir="${direction}" style="margin:0 0 32px">
  <h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(copy.heading)}</h1>
  <p style="margin:0 0 20px">${escapeHtml(copy.body)}</p>
  <p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:${COLORS.primary};color:${COLORS.card};font-weight:600;text-decoration:none">${escapeHtml(copy.button)}</a></p>
  <p style="margin:0;color:${COLORS.muted};font-size:14px">${escapeHtml(copy.validity)}<br>${escapeHtml(copy.ignore)}</p>
</div>`;
}

const plain = (copy: Copy, link: string) =>
  [copy.heading, copy.body, `${copy.button}: ${link}`, copy.validity, copy.ignore].join('\n\n');

export function passwordMail(details: MailDetails): MailMessage {
  const { ar, en } = details.purpose === 'invite' ? inviteCopy(details) : resetCopy(details);
  const { link, purpose, to } = details;
  return {
    to,
    subject: SUBJECT[purpose],
    text: [plain(ar, link), plain(en, link)].join('\n\n—\n\n'),
    html: `<!doctype html><html><body style="margin:0;padding:32px 16px;background:${COLORS.page};color:${COLORS.ink};font:16px/1.6 Arial,sans-serif"><div style="max-width:520px;margin:0 auto;padding:32px;background:${COLORS.card};border-radius:16px">${section(ar, link, 'rtl')}${section(en, link, 'ltr')}</div></body></html>`,
  };
}
