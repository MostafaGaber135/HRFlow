// Turns a queued task into one e-mail in one language for one person: the language that person saved (an invite's
// language is saved with the invited account), else the company's. Only a sign-up, which has no account yet, uses
// the language on screen.
import { Inject, Injectable } from '@nestjs/common';
import {
  describeDevice,
  LOCKED_ROLE_KEY,
  notificationParamsSchema,
  stepUpActionSchema,
  type Locale,
} from '@hrflow/shared';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PrismaService } from '../database/prisma.service.js';
import type { OtpChallenge, Prisma } from '../generated/prisma/client.js';
import { OtpService } from '../otp/otp.service.js';
import { mailContent, type MailData, type MailType } from './mail-copy.js';
import {
  formatDays,
  formatDevice,
  formatMoment,
  formatMonth,
  formatPeriod,
  recipientLocale,
} from './mail-format.js';
import { digestOf, newOpaqueToken } from '../auth/token-hash.js';
import { mailFrame } from './mail-frame.js';
import { renderMail } from './mail-layout.js';
import { newInviteToken } from '../accounts/invite-links.js';
import { MailLinks } from './mail-links.js';
import type { MailTask } from './mail-task.js';
import { MailTransport } from './mail-transport.js';

type AccountTask = Extract<MailTask, { kind: 'account' }>;

const RECIPIENT_SELECT = {
  email: true,
  nameAr: true,
  nameEn: true,
  locale: true,
  status: true,
  awaitingPassword: true,
  isOwner: true,
  role: { select: { key: true } },
  company: { select: { nameAr: true, nameEn: true, defaultLocale: true, timeZone: true } },
} as const;

interface Names {
  nameAr: string;
  nameEn: string;
}
const nameIn = ({ nameAr, nameEn }: Names, locale: Locale) => (locale === 'ar' ? nameAr : nameEn);

type Recipient = Prisma.UserGetPayload<{ select: typeof RECIPIENT_SELECT }>;

const personIn = (user: Recipient, locale: Locale) => ({
  name: nameIn(user, locale),
  company: nameIn(user.company, locale),
});
/** When it happened, in the company's time zone. */
const momentOf = (task: AccountTask, user: Recipient, locale: Locale) =>
  formatMoment(new Date(task.at ?? Date.now()), locale, user.company.timeZone);

const NOTIFICATION_MAIL: Partial<Record<string, MailType>> = {
  'leave.submitted': 'leaveSubmitted',
  'leave.approved': 'leaveApproved',
  'leave.rejected': 'leaveRejected',
  'reports.monthlyReady': 'monthlyReport',
  'attendance.checkInReminder': 'attendanceReminder',
};
const CODE_MAIL = {
  sign_up: 'verification',
  verify_email: 'verification',
  password_reset: 'passwordReset',
  email_change: 'emailChangeCode',
  step_up: 'stepUpCode',
} as const;

/** Long reasons are cut here; the full text is on the request page the button opens. */
const REASON_MAX_LENGTH = 300;

function shortened(text: string, maxLength: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= maxLength ? line : `${line.slice(0, maxLength - 1).trimEnd()}…`;
}

@Injectable()
export class MailSender {
  private readonly links: MailLinks;

  constructor(
    private readonly prisma: PrismaService,
    private readonly transport: MailTransport,
    private readonly otp: OtpService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {
    this.links = new MailLinks(environment.WEB_APP_URL);
  }

  /** Returns false when there was nothing to send, e.g. the person was deactivated meanwhile. */
  async process(task: MailTask): Promise<boolean> {
    switch (task.kind) {
      case 'check':
        return true;
      case 'purge':
        await this.otp.purgeExpired();
        return true;
      case 'otp':
        return this.sendCode(task.challengeId);
      case 'account':
        return this.sendAccountMail(task);
      case 'notification':
        return this.sendNotification(task.notificationId);
    }
  }

  /** False when the guard refused the address (demo domain during real delivery outside production). */
  private async send<Type extends MailType>(
    to: string,
    type: Type,
    locale: Locale,
    data: MailData[Type],
  ): Promise<boolean> {
    const mail = renderMail(
      mailContent(type, locale, data),
      locale,
      mailFrame(this.environment, type),
    );
    return (await this.transport.send({ to, ...mail })) === 'sent';
  }

  /** Called by the queue when an attempt to send a code failed, so the code screen can say so. */
  async recordFailedCode(challengeId: string): Promise<void> {
    await this.otp.markMail(challengeId, 'failed');
  }

  /** Sends the code mail and records the outcome. Nobody to send to reads as sent, so it tells nobody anything. */
  private async sendCode(challengeId: string): Promise<boolean> {
    const outcome = await this.deliverCode(challengeId);
    await this.otp.markMail(challengeId, outcome === 'refused' ? 'failed' : 'sent');
    return outcome === 'sent';
  }

  private async deliverCode(challengeId: string): Promise<'sent' | 'refused' | 'nobody'> {
    const delivered = (sent: boolean) => (sent ? 'sent' : 'refused');
    const pending = await this.prisma.otpChallenge.findUnique({ where: { id: challengeId } });
    if (!pending) return 'nobody';
    // A new address that already has an account: its owner is told, and no code is made.
    const { purpose, email, userId } = pending;
    if (purpose === 'sign_up' || purpose === 'email_change') {
      const owner = await this.prisma.user.findUnique({
        where: { email },
        select: RECIPIENT_SELECT,
      });
      if (owner) {
        const ownerLocale = recipientLocale(owner.locale, owner.company.defaultLocale);
        const data = { name: nameIn(owner, ownerLocale), url: this.links.page('/login') };
        return delivered(await this.send(email, 'accountExists', ownerLocale, data));
      }
    } else if (!userId) return 'nobody';
    const issued = await this.otp.issueCode(challengeId);
    if (!issued) return 'nobody';
    const { name, invited, locale } = await this.personBehind(pending);
    if (purpose === 'step_up') {
      const action = stepUpActionSchema.safeParse(pending.stepUpAction);
      if (!action.success) return 'nobody';
      const data = { name, code: issued.code, action: action.data };
      return delivered(await this.send(email, 'stepUpCode', locale, data));
    }
    const type = invited ? 'verification' : CODE_MAIL[purpose];
    return delivered(await this.send(email, type, locale, { name, code: issued.code }));
  }

  private async personBehind({
    userId,
    registrationId,
    locale: onScreen,
  }: OtpChallenge): Promise<{ name: string | null; invited: boolean; locale: Locale }> {
    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: RECIPIENT_SELECT,
      });
      if (!user) return { name: null, invited: false, locale: onScreen };
      const locale = recipientLocale(user.locale, user.company.defaultLocale);
      return { name: nameIn(user, locale), invited: user.awaitingPassword, locale };
    }
    const registration = registrationId
      ? await this.prisma.pendingRegistration.findUnique({ where: { id: registrationId } })
      : null;
    return { name: registration?.fullName ?? null, invited: false, locale: onScreen };
  }

  private async sendAccountMail(task: AccountTask): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: task.userId },
      select: RECIPIENT_SELECT,
    });
    if (user?.status !== 'active') return false;
    const locale = recipientLocale(user.locale, user.company.defaultLocale);
    const person = personIn(user, locale);
    const { email } = user;
    switch (task.type) {
      case 'welcome':
        return this.send(email, 'welcome', locale, { ...person, url: this.links.page('/login') });
      case 'addAttempt':
        return this.send(email, 'addAttempt', locale, { name: person.name });
      case 'emailChanged':
        return this.sendEmailChanged(task, user, locale);
      case 'roleChanged':
        // Somebody who has not accepted their invite has no access that could have changed.
        if (user.awaitingPassword) return false;
        return this.sendRoleChange(task, user, locale);
      case 'ownershipChanged':
        return this.sendOwnershipChange(task, user, locale);
      case 'invite':
        return this.sendInvite(task.userId, email, locale, person);
      case 'passwordChanged':
      case 'resetRequested':
        return this.send(email, task.type, locale, {
          ...person,
          url: this.links.pageFor('/forgot-password', email),
        });
      case 'newSignIn':
        return this.sendSignInAlert(task.alertId ?? '', email, locale, {
          ...person,
          timeZone: user.company.timeZone,
        });
      case 'sessionsEnded':
        return this.sendSessionsEnded(task, user, locale);
    }
  }

  private async sendEmailChanged(task: AccountTask, user: Recipient, locale: Locale) {
    if (!task.formerEmail) return false;
    return this.send(task.formerEmail, 'emailChanged', locale, {
      ...personIn(user, locale),
      newEmail: user.email,
      isAdmin: user.role.key === LOCKED_ROLE_KEY,
      url: this.links.page('/forgot-password'),
    });
  }

  private sendSessionsEnded(task: AccountTask, user: Recipient, locale: Locale): Promise<boolean> {
    const { endedDevice } = task;
    return this.send(user.email, 'sessionsEnded', locale, {
      ...personIn(user, locale),
      device: endedDevice === undefined ? null : formatDevice(describeDevice(endedDevice), locale),
      time: momentOf(task, user, locale),
      url: this.links.pageFor('/forgot-password', user.email),
    });
  }

  /** Who has the company now decides the wording, so the queued task cannot say it to the wrong person. */
  private async sendOwnershipChange(
    task: AccountTask,
    user: Recipient,
    locale: Locale,
  ): Promise<boolean> {
    const other = await this.prisma.user.findUnique({
      where: { id: task.otherUserId ?? '' },
      select: { nameAr: true, nameEn: true },
    });
    if (!other) return false;
    return this.send(user.email, 'ownershipChanged', locale, {
      ...personIn(user, locale),
      received: user.isOwner,
      otherName: nameIn(other, locale),
      time: momentOf(task, user, locale),
      url: user.isOwner
        ? this.links.page('/login')
        : this.links.pageFor('/forgot-password', user.email),
    });
  }

  private async sendRoleChange(
    task: AccountTask,
    user: Recipient,
    locale: Locale,
  ): Promise<boolean> {
    const { formerRoleId, roleId } = task;
    const roles = await this.prisma.role.findMany({
      where: { id: { in: [formerRoleId, roleId].filter((id) => id !== undefined) } },
      select: { id: true, key: true, nameAr: true, nameEn: true },
    });
    const former = roles.find((role) => role.id === formerRoleId);
    const current = roles.find((role) => role.id === roleId);
    if (!former || !current) return false;
    const change =
      current.key === LOCKED_ROLE_KEY
        ? 'adminAdded'
        : former.key === LOCKED_ROLE_KEY
          ? 'adminRemoved'
          : 'other';
    return this.send(user.email, 'roleChanged', locale, {
      ...personIn(user, locale),
      time: momentOf(task, user, locale),
      change,
      formerRole: nameIn(former, locale),
      role: nameIn(current, locale),
      url: this.links.page('/login'),
    });
  }

  /** Each attempt makes a new token, so only the latest mail's "This wasn't me" link works; only its hash is kept. */
  private async sendSignInAlert(
    alertId: string,
    email: string,
    locale: Locale,
    person: { name: string; company: string; timeZone: string },
  ): Promise<boolean> {
    const token = newOpaqueToken();
    const saved = await this.prisma.signInAlert.updateMany({
      where: { id: alertId, usedAt: null, expiresAt: { gt: new Date() } },
      data: { tokenHash: digestOf(token) },
    });
    if (saved.count === 0) return false;
    const alert = await this.prisma.signInAlert.findUniqueOrThrow({
      where: { id: alertId },
      include: { device: { select: { userAgent: true } } },
    });
    return this.send(email, 'newSignIn', locale, {
      name: person.name,
      company: person.company,
      device: formatDevice(describeDevice(alert.device.userAgent), locale),
      time: formatMoment(alert.createdAt, locale, person.timeZone),
      url: this.links.page(`/not-me#${token}`),
    });
  }

  /** Each invite e-mail gets a new token, so only the latest invite's link works. */
  private async sendInvite(
    userId: string,
    email: string,
    locale: Locale,
    person: { name: string; company: string },
  ): Promise<boolean> {
    const { token, tokenHash } = newInviteToken();
    const fresh = { gt: new Date() };
    const saved = await this.prisma.user.updateMany({
      where: { id: userId, awaitingPassword: true, inviteExpiresAt: fresh },
      data: { inviteTokenHash: tokenHash },
    });
    if (saved.count === 0) return false;
    const validFor = formatDays(this.environment.INVITE_TTL_DAYS, locale, true);
    const url = this.links.page(`/accept-invite#${token}`);
    return this.send(email, 'invite', locale, { ...person, url, validFor });
  }

  private async sendNotification(notificationId: string): Promise<boolean> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      include: { recipient: { select: RECIPIENT_SELECT } },
    });
    const type = NOTIFICATION_MAIL[notification?.messageKey ?? ''];
    if (notification?.recipient.status !== 'active' || !type) return false;
    const { recipient, entityId, companyId } = notification;
    const locale = recipientLocale(recipient.locale, recipient.company.defaultLocale);
    const person = { name: nameIn(recipient, locale), company: nameIn(recipient.company, locale) };
    if (type === 'leaveSubmitted' || type === 'leaveApproved' || type === 'leaveRejected') {
      const leave = await this.leaveDetails(entityId, companyId, locale);
      if (!leave) return false;
      const list = type === 'leaveSubmitted' ? 'approvals' : 'requests';
      const url = this.links.page(`/${list}/${leave.id}`);
      return this.send(recipient.email, type, locale, { ...person, ...leave, url });
    }
    const params = notificationParamsSchema.catch({}).parse(notification.params);
    if (type === 'monthlyReport')
      return this.send(recipient.email, type, locale, {
        ...person,
        month: formatMonth(params.month ?? '', locale),
        rate: `${String(params.rate ?? 0)}%`,
        url: this.links.page('/reports'),
      });
    return this.send(recipient.email, 'attendanceReminder', locale, {
      ...person,
      deadline: params.deadline ?? '',
      url: this.links.page('/home'),
    });
  }

  private async leaveDetails(requestId: string | null, companyId: string, locale: Locale) {
    const request = await this.prisma.leaveRequest.findFirst({
      where: { id: requestId ?? '', companyId },
      include: { leaveType: true, user: { select: { nameAr: true, nameEn: true } } },
    });
    if (!request) return null;
    return {
      id: request.id,
      employee: nameIn(request.user, locale),
      leaveType: nameIn(request.leaveType, locale),
      period: formatPeriod(request.startDate, request.endDate, locale),
      days: formatDays(request.workingDays, locale),
      requestCode: request.code,
      reason: await this.decisionReason(request),
    };
  }

  /** The comment the reviewer wrote with their decision, on one line and at most REASON_MAX_LENGTH long. */
  private async decisionReason(request: {
    id: string;
    decidedById: string | null;
    decidedAt: Date | null;
  }): Promise<string> {
    if (!request.decidedById || !request.decidedAt) return '';
    const comment = await this.prisma.requestComment.findFirst({
      where: {
        requestId: request.id,
        authorId: request.decidedById,
        createdAt: request.decidedAt,
        deletedAt: null,
      },
      select: { body: true },
    });
    return shortened(comment?.body ?? '', REASON_MAX_LENGTH);
  }
}
