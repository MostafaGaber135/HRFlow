// The public demo (DEMO_MODE=true, docs/DEMO.md): whose accounts and which company it is about. Off by default, and
// then every answer here is "no". The accounts are the 13 sample people of Nile Tech, known by their addresses.
import { Inject, Injectable } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PrismaService } from '../database/prisma.service.js';
import { findDemoCompany } from './data/demo-company.js';
import { EMPLOYEES } from './data/sample-data.js';

/** The part after the @ of the demo accounts; the tests use one of their own. */
export const DEMO_EMAIL_DOMAIN = Symbol('DEMO_EMAIL_DOMAIN');
/**
 * Written instead of the browser's name on a visitor's session. Strangers share the accounts, so nothing about a
 * visitor is kept; and such a session ends by itself when the demo is switched off.
 */
export const DEMO_DEVICE = 'demo';

/** Any number of our own. The reset holds this database lock; servers and visitors' changes wait for it. */
export const DEMO_DATA_LOCK = 14_122_026;

@Injectable()
export class DemoPolicy {
  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    @Inject(DEMO_EMAIL_DOMAIN) readonly domain: string,
    private readonly prisma: PrismaService,
  ) {}

  get isOn(): boolean {
    return this.environment.DEMO_MODE;
  }

  /** A shared account: no password, code or invite opens it while the demo is on. */
  isDemoAccount(email: string): boolean {
    const address = email.toLowerCase();
    return (
      this.isOn && EMPLOYEES.some((person) => `${person.emailLocalPart}@${this.domain}` === address)
    );
  }

  async isDemoCompany(companyId: string): Promise<boolean> {
    if (!this.isOn) return false;
    const owner = EMPLOYEES.find((person) => person.role === 'admin');
    const found = await this.prisma.user.count({
      where: { companyId, email: `${owner?.emailLocalPart ?? ''}@${this.domain}` },
    });
    return found > 0;
  }

  /** True once the sample company is there; the reset saves it complete or not at all. */
  async isReady(): Promise<boolean> {
    return this.isOn && (await findDemoCompany(this.prisma, this.domain)) !== undefined;
  }

  /** Sign-up and "Forgot password?" need a code by e-mail; with MAIL_MODE=off nobody would ever get one. */
  get offersAccountMail(): boolean {
    return this.environment.MAIL_MODE !== 'off';
  }

  /** A visitor's session from before the demo was switched off; the accounts are ordinary ones again. */
  isLeftOver(userAgent: string | null): boolean {
    return !this.isOn && userAgent === DEMO_DEVICE;
  }
}
