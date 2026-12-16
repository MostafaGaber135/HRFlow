// Sends one e-mail over SMTP (SMTP_URL). Tests replace this class with one that keeps the messages in memory.
// In development SMTP_URL points to Mailpit, which catches every message: http://localhost:8025.
import { Inject, Injectable } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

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
    this.transporter = createTransport(environment.SMTP_URL);
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({ ...message, from: this.environment.MAIL_FROM });
  }
}
