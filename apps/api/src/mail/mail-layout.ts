// The one frame every e-mail uses: header with logo, title, greeting, content, code or button, and footer. Tables
// and inline styles, because mail programs ignore style sheets; the <style> part only adds dark mode and phones.
import { OTP_LIFETIME_MINUTES, type Locale } from '@hrflow/shared';
import { FRAME, type MailContent, type RenderedMail } from './mail-content.js';

/** Mail programs cannot load the app's tokens; these are their values (docs/design/tokens.css). */
const LIGHT = {
  page: '#f6f7fb',
  card: '#ffffff',
  ink: '#0f172a',
  muted: '#52607a',
  border: '#e2e5ee',
  primary: '#4338ca',
  onPrimary: '#ffffff',
  soft: '#e7e7fb',
  softInk: '#3730a3',
};
const DARK = {
  page: '#0b1020',
  card: '#131a30',
  ink: '#e8ecf8',
  muted: '#a3adc8',
  border: '#2a3558',
  soft: '#262c5e',
  softInk: '#c7c9ff',
  link: '#a5a8ff',
};
const FONT: Record<Locale, string> = {
  ar: "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif",
  en: "Inter, 'Segoe UI', Helvetica, Arial, sans-serif",
};
/** Keeps the text of the message out of the preview line after the preheader. */
const PREHEADER_PADDING = '&#847;&zwnj;&nbsp;'.repeat(60);

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);

const DARK_STYLES = `:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){.page{background:${DARK.page}!important}.card{background:${DARK.card}!important;border-color:${DARK.border}!important}.ink{color:${DARK.ink}!important}.muted{color:${DARK.muted}!important}.link{color:${DARK.link}!important}.soft{background:${DARK.soft}!important}.soft-ink{color:${DARK.softInk}!important}.line{border-color:${DARK.border}!important}}
@media (max-width:480px){.pad{padding:24px 20px!important}.code{font-size:30px!important;letter-spacing:6px!important}}`;

/** The design's mark: a rounded primary square with a check, then the name. */
const MARK_SIZE = 40;

/**
 * The header logo. Drawn with a table cell and a check character, so it shows in Gmail and Outlook even with pictures
 * blocked (Outlook on Windows draws the square without rounded corners). A configured PNG replaces only the mark.
 */
function logo(pictureUrl: string | undefined): string {
  const size = String(MARK_SIZE);
  const mark = pictureUrl
    ? `<img src="${escapeHtml(pictureUrl)}" width="${size}" height="${size}" alt="HRFlow" style="display:block;border:0">`
    : `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td width="${size}" height="${size}" align="center" valign="middle" bgcolor="${LIGHT.primary}" style="width:${size}px;height:${size}px;border-radius:10px;background:${LIGHT.primary};color:${LIGHT.onPrimary};font-family:'Segoe UI Symbol','Arial Unicode MS',Arial,sans-serif;font-size:22px;line-height:${size}px;font-weight:700;text-align:center;mso-line-height-rule:exactly" aria-hidden="true">&#10003;</td></tr></table>`;
  const name = `<span class="ink" style="font-size:18px;font-weight:700;color:${LIGHT.ink}">HRFlow</span>`;
  // Two cells in the reading direction of the message: the mark at the start, the name after it.
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td valign="middle" style="padding:0">${mark}</td><td valign="middle" style="padding:0 10px">${name}</td></tr></table>`;
}

/** What the frame needs besides the content: all absolute, because mail programs have no base address. */
export interface MailFrame {
  /** A public PNG (MAIL_LOGO_URL). Without it the logo mark is drawn in HTML and no picture is loaded. */
  logoUrl?: string;
  /** The help address in the footer (MAIL_SUPPORT_ADDRESS); without it that line is left out. */
  supportAddress?: string;
  /** Replies reach somebody (MAIL_REPLY_TO is set); otherwise the footer asks people not to reply. */
  repliesRead?: boolean;
  /** Notification mails link to the switches that turn them off. */
  settingsUrl?: string;
}

/** Content of one locale, written as table rows. */
class HtmlWriter {
  private readonly start: 'right' | 'left';
  private readonly supportAddress: string | undefined;

  constructor(
    private readonly content: MailContent,
    private readonly locale: Locale,
    private readonly frame: MailFrame,
  ) {
    this.supportAddress = frame.supportAddress;
    this.start = locale === 'ar' ? 'right' : 'left';
  }

  private paragraph(html: string, { muted = false, size = 16, gap = 16 } = {}): string {
    const color = muted ? LIGHT.muted : LIGHT.ink;
    const name = muted ? 'muted' : 'ink';
    return `<p class="${name}" style="margin:0 0 ${String(gap)}px;font-size:${String(size)}px;line-height:1.7;color:${color};text-align:${this.start}">${html}</p>`;
  }

  private facts(): string {
    const { facts } = this.content;
    if (!facts?.length) return '';
    const rows = facts
      .map(
        ({ label, value }) =>
          `<tr><td class="muted line" style="padding:10px 0;border-bottom:1px solid ${LIGHT.border};font-size:14px;color:${LIGHT.muted};text-align:${this.start}">${escapeHtml(label)}</td><td class="ink line" style="padding:10px 0;border-bottom:1px solid ${LIGHT.border};font-size:15px;font-weight:600;color:${LIGHT.ink};text-align:${this.start === 'right' ? 'left' : 'right'}"><bdi>${escapeHtml(value)}</bdi></td></tr>`,
      )
      .join('');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;border-collapse:collapse">${rows}</table>`;
  }

  private code(): string {
    const { code } = this.content;
    if (!code) return '';
    const words = FRAME[this.locale];
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td class="soft" align="center" style="padding:20px 12px;border-radius:14px;background:${LIGHT.soft}"><div class="soft-ink" style="margin:0 0 6px;font-size:13px;color:${LIGHT.softInk}">${words.codeLabel}</div><div class="code soft-ink" dir="ltr" style="direction:ltr;unicode-bidi:embed;font-family:'Courier New',Consolas,monospace;font-size:38px;line-height:1.2;font-weight:700;letter-spacing:10px;color:${LIGHT.softInk}">${escapeHtml(code)}</div></td></tr></table>${this.paragraph(`${words.codeValidity(OTP_LIFETIME_MINUTES)}<br>${words.codeSecret}`, { muted: true, size: 14 })}`;
  }

  private button(): string {
    const { button } = this.content;
    if (!button) return '';
    const url = escapeHtml(button.url);
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td align="center" bgcolor="${LIGHT.primary}" style="border-radius:10px;background:${LIGHT.primary}"><a href="${url}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:700;color:${LIGHT.onPrimary};text-decoration:none">${escapeHtml(button.label)}</a></td></tr></table>${this.paragraph(`${FRAME[this.locale].fallback}<br><a class="link" href="${url}" dir="ltr" style="color:${LIGHT.primary};word-break:break-all">${url}</a>`, { muted: true, size: 13 })}`;
  }

  private footer(): string {
    const words = FRAME[this.locale];
    const lines = [
      ...(this.content.company ? [words.sentFor(this.content.company)] : []),
      words.automated(this.frame.repliesRead ?? false),
      ...(this.supportAddress ? [words.support(this.supportAddress)] : []),
      words.product,
    ];
    const settings = this.frame.settingsUrl
      ? [
          `<a class="link" href="${escapeHtml(this.frame.settingsUrl)}" style="color:${LIGHT.primary}">${escapeHtml(words.settings)}</a>`,
        ]
      : [];
    return [...lines.map(escapeHtml), ...settings]
      .map((html) => this.paragraph(html, { muted: true, size: 12, gap: 4 }))
      .join('');
  }

  private body(): string {
    const { content } = this;
    return [
      `<h1 class="ink" style="margin:0 0 16px;font-size:22px;line-height:1.5;color:${LIGHT.ink};text-align:${this.start}">${escapeHtml(content.title)}</h1>`,
      this.paragraph(escapeHtml(FRAME[this.locale].greeting(content.name))),
      ...content.paragraphs.map((text) => this.paragraph(escapeHtml(text))),
      this.code(),
      this.facts(),
      this.button(),
      content.ignore
        ? this.paragraph(escapeHtml(content.ignore), { muted: true, size: 14, gap: 0 })
        : '',
    ].join('');
  }

  document(): string {
    const dir = this.locale === 'ar' ? 'rtl' : 'ltr';
    const family = FONT[this.locale];
    return `<!doctype html>
<html lang="${this.locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(this.content.subject)}</title><style>${DARK_STYLES}</style></head>
<body class="page" style="margin:0;padding:0;background:${LIGHT.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(this.content.preheader)}${PREHEADER_PADDING}</div>
<table role="presentation" class="page" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="background:${LIGHT.page};font-family:${family}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${family}">
<tr><td style="padding:0 4px 16px;text-align:${this.start}">${logo(this.frame.logoUrl)}</td></tr>
<tr><td class="card pad" style="padding:32px;border:1px solid ${LIGHT.border};border-radius:16px;background:${LIGHT.card}">${this.body()}<div class="line" style="margin:24px 0 16px;border-top:1px solid ${LIGHT.border};font-size:0;line-height:0">&nbsp;</div>${this.footer()}</td></tr>
</table></td></tr></table></body></html>`;
  }
}

function toText(content: MailContent, locale: Locale, frame: MailFrame): string {
  const words = FRAME[locale];
  const { supportAddress, settingsUrl } = frame;
  const blocks = [
    content.title,
    words.greeting(content.name),
    ...content.paragraphs,
    content.code ? `${words.codeLabel}:\n${content.code}` : '',
    content.code ? `${words.codeValidity(OTP_LIFETIME_MINUTES)}\n${words.codeSecret}` : '',
    (content.facts ?? []).map(({ label, value }) => `${label}: ${value}`).join('\n'),
    content.button ? `${content.button.label}:\n${content.button.url}` : '',
    content.ignore ?? '',
    '—',
    [
      ...(content.company ? [words.sentFor(content.company)] : []),
      words.automated(frame.repliesRead ?? false),
      ...(supportAddress ? [words.support(supportAddress)] : []),
      words.product,
      ...(settingsUrl ? [`${words.settings}: ${settingsUrl}`] : []),
    ].join('\n'),
  ];
  return blocks.filter(Boolean).join('\n\n');
}

export function renderMail(content: MailContent, locale: Locale, frame: MailFrame): RenderedMail {
  return {
    subject: content.subject,
    text: toText(content, locale, frame),
    html: new HtmlWriter(content, locale, frame).document(),
  };
}
