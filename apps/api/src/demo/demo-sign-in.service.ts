// One click into the demo company as its owner, a manager or an employee. No password is involved, and nothing about
// the visitor is kept: no address, no browser name, no known device and no e-mail.
import { Injectable } from '@nestjs/common';
import { isoDateInTimeZone, type DemoRole } from '@hrflow/shared';
import { SessionService, type StartedSession } from '../auth/session.service.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { EMPLOYEES } from './data/sample-data.js';
import { DEMO_DEVICE, DemoPolicy } from './demo-policy.js';

/** A classroom or an office shares one address; a script that opens sessions all day does not get far. */
export const DEMO_SIGN_IN_RULE = { limit: 30, windowSeconds: 15 * 60 };

function anyOf<Item>(items: readonly Item[]): Item | undefined {
  return items[Math.floor(Math.random() * items.length)];
}

@Injectable()
export class DemoSignInService {
  constructor(
    private readonly demo: DemoPolicy,
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly limiter: RateLimiter,
    private readonly clock: Clock,
  ) {}

  async signIn(role: DemoRole, clientIp: string): Promise<StartedSession> {
    // Switched off, the route does not exist.
    if (!this.demo.isOn) throw new ApiException('NOT_FOUND');
    const attempt = await this.limiter.hit(`demo-sign-in:ip:${clientIp}`, DEMO_SIGN_IN_RULE);
    if (!attempt.allowed)
      throw new ApiException('RATE_LIMITED', undefined, attempt.retryAfterSeconds);
    const owner = await (role === 'employee' ? this.employee() : this.leader(role));
    if (!owner) throw new ApiException('NOT_FOUND');
    return this.sessions.start(owner, { persistent: false, device: DEMO_DEVICE });
  }

  private addressesOf(role: 'admin' | 'manager' | 'employee'): string[] {
    return EMPLOYEES.filter((person) => person.role === role && person.active).map(
      (person) => `${person.emailLocalPart}@${this.demo.domain}`,
    );
  }

  private async leader(role: 'owner' | 'manager') {
    const [email = ''] = this.addressesOf(role === 'owner' ? 'admin' : 'manager');
    const user = await this.prisma.user.findFirst({
      where: { email, status: 'active' },
      select: { id: true, companyId: true },
    });
    return user && { userId: user.id, companyId: user.companyId };
  }

  /** Somebody who can still check in today, so every visitor can try it; when nobody is left, anybody. */
  private async employee() {
    const people = await this.prisma.user.findMany({
      where: { email: { in: this.addressesOf('employee') }, status: 'active' },
      select: { id: true, companyId: true, company: { select: { timeZone: true } } },
    });
    const [first] = people;
    if (!first) return null;
    const today = isoDateInTimeZone(this.clock.now(), first.company.timeZone);
    const busy = await this.prisma.attendance.findMany({
      where: {
        companyId: first.companyId,
        workDate: new Date(`${today}T00:00:00Z`),
        OR: [{ checkInAt: { not: null } }, { status: 'leave' }],
      },
      select: { userId: true },
    });
    const taken = new Set(busy.map((row) => row.userId));
    const person = anyOf(people.filter(({ id }) => !taken.has(id))) ?? anyOf(people);
    return person ? { userId: person.id, companyId: person.companyId } : null;
  }
}
