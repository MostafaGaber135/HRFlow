// Sends one e-mail over SMTP: to Mailpit (MAIL_MODE=mailpit, http://localhost:8025) or to the provider in SMTP_URL
// (MAIL_MODE=smtp). Tests replace this class or point it at a fake server. Never logs the server address or a body.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { domainOf, isRefusedRecipient, mailServerUrl } from './mail-guard.js';

/** Nodemailer waits two minutes by default, far too long to notice a mail server that does not answer. */
const TIMEOUT_MILLISECONDS = 10_000;

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** `refused`: the guard kept a demo address from real delivery; nothing was sent. */
export type SendOutcome = 'sent' | 'refused';

@Injectable()
export class MailTransport {
  private readonly logger = new Logger(MailTransport.name);
  private readonly transporter: Transporter;

  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {
    this.transporter = createTransport({
      url: mailServerUrl(environment),
      connectionTimeout: TIMEOUT_MILLISECONDS,
      greetingTimeout: TIMEOUT_MILLISECONDS,
    });
  }

  /** Connects and signs in without sending anything; rejects when the mail server cannot be used. */
  async verify(): Promise<void> {
    await this.transporter.verify();
  }

  async send(message: MailMessage): Promise<SendOutcome> {
    const { MAIL_FROM_ADDRESS, MAIL_FROM_NAME, MAIL_REPLY_TO } = this.environment;
    if (isRefusedRecipient(message.to, this.environment)) {
      this.logger.warn(
        `Not sent: ${domainOf(message.to)} is a demo or test domain, and real delivery is on outside production.`,
      );
      return 'refused';
    }
    await this.transporter.sendMail({
      ...message,
      from: { name: MAIL_FROM_NAME, address: MAIL_FROM_ADDRESS },
      ...(MAIL_REPLY_TO ? { replyTo: MAIL_REPLY_TO } : {}),
      // Says "automated" to other mail servers, so no out-of-office reply comes back.
      headers: { 'Auto-Submitted': 'auto-generated' },
    });
    return 'sent';
  }
}
