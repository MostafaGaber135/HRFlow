// What one e-mail says, before any layout: the same content becomes the HTML part and the plain-text part.
import type { Locale } from '@hrflow/shared';

export interface MailFact {
  label: string;
  value: string;
}

export interface MailContent {
  subject: string;
  /** Shown by mail programs after the subject in the list of messages. */
  preheader: string;
  title: string;
  /** Null when the reader's name is not known. */
  name: string | null;
  paragraphs: readonly string[];
  facts?: readonly MailFact[];
  /** A one-time code, shown large. */
  code?: string;
  button?: { label: string; url: string };
  /** What to do when the message was not expected. */
  ignore?: string;
  company?: string;
}

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

/** Words of the frame around every message. */
export const FRAME: Record<
  Locale,
  {
    greeting: (name: string | null) => string;
    codeLabel: string;
    codeValidity: (minutes: number) => string;
    codeSecret: string;
    fallback: string;
    product: string;
    /** `repliesRead`: a Reply-To address is configured, so an answer reaches somebody. */
    automated: (repliesRead: boolean) => string;
    /** Only used when a help address is configured. */
    support: (address: string) => string;
    sentFor: (company: string) => string;
    settings: string;
  }
> = {
  ar: {
    greeting: (name) => (name ? `مرحبًا ${name}،` : 'مرحبًا،'),
    codeLabel: 'رمز التحقق',
    codeValidity: (minutes) => `الرمز صالح لمدة ${String(minutes)} دقائق ويُستخدم مرة واحدة.`,
    codeSecret: 'لا تشارك هذا الرمز مع أي شخص، ولن نطلبه منك أبدًا.',
    fallback: 'إذا لم يعمل الزر، فانسخ هذا الرابط إلى المتصفح:',
    product: 'HRFlow · الحضور والإجازات والموافقات',
    automated: (repliesRead) =>
      repliesRead
        ? 'هذه رسالة آلية، ويمكنك الرد عليها إذا احتجت إلى مساعدة.'
        : 'هذه رسالة آلية، من فضلك لا ترد عليها.',
    support: (address) => `للمساعدة راسلنا على ${address}`,
    sentFor: (company) => `أُرسلت بخصوص حسابك في ${company}.`,
    settings: 'إدارة إشعارات البريد',
  },
  en: {
    greeting: (name) => (name ? `Hello ${name},` : 'Hello,'),
    codeLabel: 'Verification code',
    codeValidity: (minutes) => `The code is valid for ${String(minutes)} minutes and works once.`,
    codeSecret: 'Do not share this code with anyone. We will never ask you for it.',
    fallback: 'If the button does not work, copy this link into your browser:',
    product: 'HRFlow · Attendance, leave and approvals',
    automated: (repliesRead) =>
      repliesRead
        ? 'This is an automated message. You can reply to it if you need help.'
        : "This is an automated message, please don't reply.",
    support: (address) => `Need help? Write to ${address}`,
    sentFor: (company) => `Sent about your account at ${company}.`,
    settings: 'Manage e-mail notifications',
  },
};
