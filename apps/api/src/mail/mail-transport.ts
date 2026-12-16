// Sends one e-mail over SMTP (SMTP_URL). Tests replace this class with one that keeps the messages in memory.
// In development SMTP_URL points to Mailpit, which catches every message: http://localhost:8025.
import { Inject, Injectable } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { LOGO_CID, LOGO_PNG_BASE64 } from './logo.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

/** Nodemailer waits two minutes by default, far too long to notice a mail server that does not answer. */
const TIMEOUT_MILLISECONDS = 10_000;

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

@Injectable()
export class MailTransport {
  private readonly transporter: Transporter;

  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {
    this.transporter = createTransport({
      url: environment.SMTP_URL,
      connectionTimeout: TIMEOUT_MILLISECONDS,
      greetingTimeout: TIMEOUT_MILLISECONDS,
    });
  }

  /** Connects and signs in without sending anything; rejects when the mail server cannot be used. */
  async verify(): Promise<void> {
    await this.transporter.verify();
  }

  async send(message: MailMessage): Promise<void> {
    const { MAIL_FROM, MAIL_SUPPORT_ADDRESS } = this.environment;
    await this.transporter.sendMail({
      ...message,
      from: MAIL_FROM,
      ...(MAIL_SUPPORT_ADDRESS ? { replyTo: MAIL_SUPPORT_ADDRESS } : {}),
      attachments: [
        {
          filename: 'hrflow.png',
          cid: LOGO_CID,
          content: LOGO_PNG_BASE64,
          encoding: 'base64',
          contentType: 'image/png',
          contentDisposition: 'inline',
        },
      ],
      // Says "automated" to other mail servers, so no out-of-office reply comes back.
      headers: { 'Auto-Submitted': 'auto-generated' },
    });
  }
}
