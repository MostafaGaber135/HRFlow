// The startup check names the service that is down, stays quiet about passwords, and never throws.
import { Logger } from '@nestjs/common';
import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Environment } from '../config/environment.js';
import { MailCheck } from './mail-check.js';
import { MailTransport } from './mail-transport.js';

const answering = { ping: () => Promise.resolve('PONG') };
const refusing = { ping: () => Promise.reject(new Error('connect ECONNREFUSED')) };

let server: Server;
let port: number;

/** The few SMTP replies a connection check needs. */
beforeEach(async () => {
  server = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.write('220 test\r\n');
    socket.on('data', () => socket.write('250 OK\r\n'));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});
afterEach(() => {
  server.close();
  vi.restoreAllMocks();
});

function checkWith(redis: typeof answering, overrides: Partial<Environment> = {}): MailCheck {
  const environment = {
    REDIS_URL: 'redis://:redis-secret@localhost:6379',
    MAIL_MODE: 'mailpit',
    MAILPIT_SMTP_URL: `smtp://127.0.0.1:${String(port)}`,
    JOBS_ENABLED: true,
    DEMO_MODE: false,
    ...overrides,
  } as Environment;
  return new MailCheck(environment, redis, new MailTransport(environment));
}

describe('MailCheck', () => {
  it('finds nothing wrong when Redis and SMTP answer', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await checkWith(answering).report();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Account mail is ready'));
  });

  it('names an unreachable mail server without its password', async () => {
    const closed = await new Promise<number>((resolve) => {
      const unused = createServer().listen(0, '127.0.0.1', () => {
        const { port: free } = unused.address() as AddressInfo;
        unused.close(() => {
          resolve(free);
        });
      });
    });
    const SMTP_URL = `smtp://user:smtp-secret@127.0.0.1:${String(closed)}`;
    const problems = await checkWith(answering, { MAIL_MODE: 'smtp', SMTP_URL }).findProblems();
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/SMTP at 127\.0\.0\.1:\d+.*ECONNREFUSED/);
    expect(problems[0]).not.toContain('smtp-secret');
  });

  it('names an unreachable queue without its password', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await checkWith(refusing).report();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/Redis at localhost:6379/));
    expect(error).not.toHaveBeenCalledWith(expect.stringContaining('redis-secret'));
  });

  it('warns when this server does not run the mail worker', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await checkWith(answering, { JOBS_ENABLED: false }).report();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('JOBS_ENABLED is false'));
  });
});
