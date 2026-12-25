// The demo's data is prepared behind a running server: it never holds up or stops the start, tries a limited number
// of times, says what visitors see meanwhile, and is not done twice in a row.
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Environment } from '../config/environment.js';
import type { DemoPolicy } from './demo-policy.js';
import { DemoPreparationService, PREPARATION_ATTEMPTS } from './demo-preparation.service.js';
import type { DemoResetService } from './demo-reset.service.js';

afterEach(() => vi.restoreAllMocks());

function serviceWith(
  reset: () => Promise<string>,
  {
    exists = false,
    isOn = true,
    environment = { JOBS_ENABLED: true, REDIS_URL: 'redis://localhost' },
  }: { exists?: boolean; isOn?: boolean; environment?: Partial<Environment> } = {},
) {
  const demo = { isOn, isReady: () => Promise.resolve(exists) } as DemoPolicy;
  const errors = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const service = new DemoPreparationService(environment as Environment, demo, {
    reset,
  } as DemoResetService);
  return { service, messages: () => errors.mock.calls.map(([message]) => String(message)) };
}

describe('DemoPreparationService', () => {
  it('does not hold up the start, and does nothing outside the demo', () => {
    const reset = vi.fn(() => new Promise<string>(() => undefined));
    serviceWith(reset).service.onApplicationBootstrap();
    expect(reset).toHaveBeenCalledTimes(1);
    serviceWith(reset, { isOn: false }).service.onApplicationBootstrap();
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('tries again until it works', async () => {
    const reset = vi.fn(() => Promise.resolve('id')).mockRejectedValueOnce(new Error('asleep'));
    const { service, messages } = serviceWith(reset);
    await service.prepare({ firstWait: 1 });
    expect(reset).toHaveBeenCalledTimes(2);
    expect(messages()).toEqual([
      expect.stringMatching(/could not be created.*attempt 1 of 5.*asleep.*Trying again soon/),
    ]);
  });

  it('gives up after the limit, and says the old data stays when there is some', async () => {
    const reset = vi.fn(() => Promise.reject(new Error('no space')));
    const { service, messages } = serviceWith(reset, { exists: true });
    await service.prepare({ firstWait: 1 });
    expect(reset).toHaveBeenCalledTimes(PREPARATION_ATTEMPTS);
    expect(messages()).toHaveLength(PREPARATION_ATTEMPTS);
    expect(messages().at(-1)).toMatch(/old data stays in use.*no space.*Giving up/);
  });

  it('a visitor starts the creation only without Redis, once, and not again right after it failed', async () => {
    const withRedis = vi.fn(() => Promise.resolve('id'));
    serviceWith(withRedis).service.createForVisitor();
    expect(withRedis).not.toHaveBeenCalled();

    const reset = vi.fn(() => Promise.reject(new Error('down')));
    const { service } = serviceWith(reset, { environment: { JOBS_ENABLED: false } });
    const prepare = vi.spyOn(service, 'prepare');
    service.createForVisitor();
    service.createForVisitor();
    expect(reset).toHaveBeenCalledExactlyOnceWith({ onlyIfMissing: true });
    service.onApplicationShutdown();
    expect(await prepare.mock.results[0]?.value).toBe(false);
    service.createForVisitor();
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('tells the timer whether the reset worked', async () => {
    const works = serviceWith(() => Promise.resolve('id')).service;
    expect(await works.resetForTimer()).toBe(true);
    expect(await works.resetForTimer()).toBe(true);
    const { service } = serviceWith(() => Promise.reject(new Error('down')));
    const failing = service.resetForTimer();
    service.onApplicationShutdown();
    expect(await failing).toBe(false);
  });

  it('stops trying when the server stops', async () => {
    const reset = vi.fn(() => Promise.reject(new Error('down')));
    const { service } = serviceWith(reset);
    const preparing = service.prepare({ firstWait: 60_000 });
    await vi.waitFor(() => {
      expect(reset).toHaveBeenCalled();
    });
    service.onApplicationShutdown();
    await preparing;
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('the hourly job joins a reset that is running and skips one that just finished', async () => {
    let finish: (id: string) => void = () => undefined;
    const reset = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const { service } = serviceWith(reset);
    const both = [service.prepare({ firstWait: 1 }), service.resetUnlessFresh()];
    finish('id');
    await Promise.all(both);
    await service.resetUnlessFresh();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
