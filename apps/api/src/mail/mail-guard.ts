// Outside production, real delivery (MAIL_MODE=smtp) refuses addresses on demo and test domains: sample people
// must never get mail, and mail that bounces hurts the sender's name with mail providers.
import type { Environment } from '../config/environment.js';

/** Reserved for examples (RFC 2606, RFC 6761) or used by our sample data. */
const DEMO_DOMAINS = ['example.com', 'example.net', 'example.org', 'test.com'] as const;
const DEMO_SUFFIXES = ['.example', '.test', '.local', '.localhost', '.invalid'] as const;
/** The sample company's domain from the design (src/demo/data/sample-data.ts). It does not exist today. */
export const SAMPLE_COMPANY_DOMAIN = 'nile-tech.example';

export function domainOf(address: string): string {
  return address
    .slice(address.lastIndexOf('@') + 1)
    .trim()
    .toLowerCase();
}

export function isDemoAddress(address: string): boolean {
  const domain = domainOf(address);
  if (domain === SAMPLE_COMPANY_DOMAIN || (DEMO_DOMAINS as readonly string[]).includes(domain))
    return true;
  return DEMO_SUFFIXES.some((suffix) => domain.endsWith(suffix) || `.${domain}` === suffix);
}

/**
 * True when this address must not be sent to now. Mailpit catches everything, so it needs no guard; but while the
 * public demo is on, nothing at all goes to its accounts, and with MAIL_MODE=off to nobody.
 */
export function isRefusedRecipient(
  address: string,
  { NODE_ENV, MAIL_MODE, DEMO_MODE }: Pick<Environment, 'NODE_ENV' | 'MAIL_MODE' | 'DEMO_MODE'>,
): boolean {
  if (MAIL_MODE === 'off') return true;
  if (DEMO_MODE && domainOf(address) === SAMPLE_COMPANY_DOMAIN) return true;
  return MAIL_MODE === 'smtp' && NODE_ENV !== 'production' && isDemoAddress(address);
}

/** The SMTP server this mode uses: Mailpit, or the provider's. */
export function mailServerUrl(
  environment: Pick<Environment, 'MAIL_MODE' | 'MAILPIT_SMTP_URL' | 'SMTP_URL'>,
): string {
  return environment.MAIL_MODE === 'smtp' && environment.SMTP_URL
    ? environment.SMTP_URL
    : environment.MAILPIT_SMTP_URL;
}
