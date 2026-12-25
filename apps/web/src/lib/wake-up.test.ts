// Waking a sleeping server: only the harmless question is cut and repeated, everything else waits and is sent once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const READY = { enabled: true, ready: true, accountMail: false };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const MINUTE = 60_000;

let probe: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
let wake: typeof import('./wake-up');

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  probe = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(json(READY)),
  );
  vi.stubGlobal('fetch', probe);
  wake = await import('./wake-up');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const state = () => wake.useWakeStore.getState().state;

describe('waking the server', () => {
  it('is off unless the build asks for it', () => {
    expect(wake.apiMaySleep()).toBe(false);
    vi.stubEnv('VITE_API_SLEEPS', 'true');
    expect(wake.apiMaySleep()).toBe(true);
  });

  it('asks once for many requests, sends each once, and shows nothing when the server is awake', async () => {
    const request = vi.fn(() => Promise.resolve(json({})));
    await Promise.all([1, 2, 3].map(() => wake.throughWakeUp(request, false)));
    await wake.throughWakeUp(request, true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(4);
    expect(state()).toBe('awake');
  });

  it('cuts a question that hangs, and takes no page, error or unfinished company for an answer', async () => {
    probe
      .mockImplementationOnce(
        (_url, { signal }) =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => {
              reject(new Error('cut'));
            });
          }),
      )
      .mockResolvedValueOnce(json({}, 504))
      .mockResolvedValueOnce(new Response('<!doctype html>'))
      .mockResolvedValueOnce(json({ ...READY, ready: false }));
    const request = vi.fn(() => Promise.resolve(json({})));
    const answer = wake.throughWakeUp(request, false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(state()).toBe('awake');
    await vi.advanceTimersByTimeAsync(8_000);
    expect(state()).toBe('waking');
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4_000);
    await answer;
    expect(probe).toHaveBeenCalledTimes(5);
    expect(request).toHaveBeenCalledTimes(1);
    expect(state()).toBe('awake');
  });

  it('stops after five minutes until somebody tries again', async () => {
    probe.mockRejectedValue(new Error('down'));
    const answer = wake.throughWakeUp(() => Promise.resolve(json({})), false);
    await vi.advanceTimersByTimeAsync(5 * MINUTE + 5_000);
    expect(state()).toBe('stuck');
    const asked = probe.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(probe).toHaveBeenCalledTimes(asked);
    probe.mockResolvedValue(json(READY));
    wake.useWakeStore.getState().tryAgain();
    await vi.advanceTimersByTimeAsync(100);
    expect((await answer).ok).toBe(true);
    expect(state()).toBe('awake');
  });

  it('asks again after a long quiet time', async () => {
    const request = () => Promise.resolve(json({}));
    await wake.throughWakeUp(request, true);
    await vi.advanceTimersByTimeAsync(9 * MINUTE);
    await wake.throughWakeUp(request, true);
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(11 * MINUTE);
    await wake.throughWakeUp(request, true);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('repeats reading once when the server fell asleep, and never a change', async () => {
    const request = vi.fn(() => Promise.resolve(json({}))).mockResolvedValueOnce(json({}, 502));
    expect((await wake.throughWakeUp(request, true)).ok).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    const change = vi.fn(() => Promise.resolve(json({}, 504)));
    await expect(wake.throughWakeUp(change, false)).rejects.toThrow();
    expect(change).toHaveBeenCalledTimes(1);
  });
});
