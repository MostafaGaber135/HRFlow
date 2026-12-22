// The real transport against a fake SMTP server on this computer: sender, reply address, both text and HTML,
// the logo as an https image, no attachments, and the guard that keeps demo addresses from real delivery.
import { Logger } from '@nestjs/common';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Environment } from '../config/environment.js';
import { mailContent } from './mail-copy.js';
import { mailFrame } from './mail-frame.js';
import { renderMail } from './mail-layout.js';
import { withoutAddresses } from './mail.queue.js';
import { MailTransport } from './mail-transport.js';

let server: Server;
let port: number;
let received: string[];

/** Just enough SMTP to accept a message; keeps what came after DATA. */
function fakeSmtp(socket: import('node:net').Socket): void {
  let data: string | null = null;
  socket.on('error', () => undefined);
  socket.write('220 fake\r\n');
  socket.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    if (data !== null) {
      data += text;
      if (!data.endsWith('\r\n.\r\n')) return;
      received.push(data);
      data = null;
      socket.write('250 queued\r\n');
    } else if (/^DATA/im.test(text)) {
      data = '';
      socket.write('354 go on\r\n');
    } else if (/^QUIT/im.test(text)) socket.end('221 bye\r\n');
    else socket.write('250 OK\r\n');
  });
}

beforeEach(async () => {
  received = [];
  server = createServer(fakeSmtp);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});
afterEach(() => {
  server.close();
  vi.restoreAllMocks();
});

function transportWith(overrides: Partial<Environment> = {}): MailTransport {
  return new MailTransport({
    NODE_ENV: 'development',
    MAIL_MODE: 'smtp',
    SMTP_URL: `smtp://127.0.0.1:${String(port)}`,
    MAILPIT_SMTP_URL: 'smtp://127.0.0.1:1',
    MAIL_FROM_ADDRESS: 'hr@company.test',
    MAIL_FROM_NAME: 'HRFlow Team',
    MAIL_REPLY_TO: 'support@company.test',
    ...overrides,
  } as Environment);
}

const settings = {
  WEB_APP_URL: 'https://hr.company.com',
  MAIL_LOGO_URL: 'https://cdn.company.com/email/logo.png',
  MAIL_SUPPORT_ADDRESS: 'help@company.com',
};
const message = (to: string) => {
  const data = { name: 'Mona', company: 'Nile', url: 'https://hr.company.com/login' };
  return { to, ...renderMail(mailContent('welcome', 'en', data), 'en', mailFrame(settings)) };
};

describe('MailTransport', () => {
  it('sends text and HTML from the configured sender, with the configured logo picture', async () => {
    expect(await transportWith().send(message('mona@company.com'))).toBe('sent');
    const [raw = ''] = received;
    expect(raw).toMatch(/^From: HRFlow Team <hr@company\.test>/m);
    expect(raw).toMatch(/^Reply-To: support@company\.test/m);
    expect(raw).toMatch(/^Auto-Submitted: auto-generated/m);
    expect(raw).toContain('multipart/alternative');
    expect(raw).toMatch(/Content-Type: text\/plain/);
    expect(raw).toMatch(/Content-Type: text\/html/);
    const body = raw.replace(/=\r\n/g, '');
    expect(body).toContain('https://cdn.company.com/email/logo.png');
    // Replies go to MAIL_REPLY_TO; the footer names only the help address.
    expect(body).toContain('help@company.com');
    expect(body).not.toMatch(/Write to support@company\.test/);
    expect(raw).not.toMatch(/Content-Disposition: (inline|attachment)/);
  });

  it('BUG-I2 has no Reply-To header without MAIL_REPLY_TO', async () => {
    await transportWith({ MAIL_REPLY_TO: undefined }).send(message('mona@company.com'));
    expect(received).toHaveLength(1);
    expect(received[0]).not.toMatch(/^Reply-To:/im);
  });

  it('refuses demo addresses during real delivery outside production, and says so without the address', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    expect(await transportWith().send(message('mona@example.com'))).toBe('refused');
    expect(received).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('example.com is a demo'));
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('mona@');
  });

  it('sends demo addresses to Mailpit, where nothing leaves the computer', async () => {
    const mailpit = transportWith({
      MAIL_MODE: 'mailpit',
      MAILPIT_SMTP_URL: `smtp://127.0.0.1:${String(port)}`,
    });
    expect(await mailpit.send(message('mona@example.com'))).toBe('sent');
    expect(received).toHaveLength(1);
  });
});

describe('the failure log', () => {
  it('keeps the error and drops addresses', () => {
    expect(withoutAddresses('550 5.1.1 <mona@company.com>: Recipient address rejected')).toBe(
      '550 5.1.1 <[address]>: Recipient address rejected',
    );
    expect(withoutAddresses('connect ECONNREFUSED 127.0.0.1:465')).toBe(
      'connect ECONNREFUSED 127.0.0.1:465',
    );
  });
});
