// Waking a sleeping server: only the harmless question is cut and repeated, everything else waits and is sent once, or
// not at all when the server stays silent for a minute.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const READY = { enabled: true, ready: true, accountMail: false };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const MINUTE = 60_000;
const hangs = (_url: string, { signal }: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    signal?.addEventListener('abort', () => {
      reject(new Error('cut'));
    });
  });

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

describe('waking the server', () => {
  it('is off unless the build asks for it', () => {
    expect(wake.apiMaySleep()).toBe(false);
    vi.stubEnv('VITE_API_SLEEPS', 'true');
    expect(wake.apiMaySleep()).toBe(true);
  });

  it('asks once for many requests and sends each once', async () => {
    const request = vi.fn(() => Promise.resolve(json({})));
    await Promise.all([1, 2, 3].map(() => wake.throughWakeUp(request, false)));
    await wake.throughWakeUp(request, true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(4);
    expect(wake.serverAnswered()).toBe(true);
  });

  it('cuts a question that hangs, and takes no page, error or unfinished company for an answer', async () => {
    probe
      .mockImplementationOnce(hangs)
      .mockResolvedValueOnce(json({}, 504))
      .mockResolvedValueOnce(new Response('<!doctype html>'))
      .mockResolvedValueOnce(json({ ...READY, ready: false }));
    const request = vi.fn(() => Promise.resolve(json({})));
    const answer = wake.throughWakeUp(request, false);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4_000);
    await answer;
    expect(probe).toHaveBeenCalledTimes(5);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['refuses', () => Promise.reject(new Error('down'))],
    ['hangs', hangs],
  ])('gives up after a minute when the server %s: nothing was sent', async (_how, silence) => {
    probe.mockImplementation(silence);
    const request = vi.fn(() => Promise.resolve(json({})));
    const outcomes = [true, false].map((repeatable) =>
      wake.throughWakeUp(request, repeatable).then(
        () => 'sent',
        () => 'failed',
      ),
    );
    const done = vi.fn();
    void Promise.all(outcomes).then(done);
    await vi.advanceTimersByTimeAsync(MINUTE - 100);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalledExactlyOnceWith(['failed', 'failed']);
    expect(request).not.toHaveBeenCalled();
    expect(wake.serverAnswered()).toBe(false);

    const asked = probe.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(probe).toHaveBeenCalledTimes(asked);
    probe.mockResolvedValue(json(READY));
    expect((await wake.throughWakeUp(request, false)).ok).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(wake.serverAnswered()).toBe(true);
  });

  it('waits a minute only once, until the server has answered again', async () => {
    const patience = async () => {
      const start = Date.now();
      let end = 0;
      wake
        .throughWakeUp(() => Promise.resolve(json({}, 502)), false)
        .catch(() => (end = Date.now()));
      await vi.advanceTimersByTimeAsync(2 * MINUTE);
      return (end - start) / 1_000;
    };
    probe.mockRejectedValue(new Error('down'));
    expect([await patience(), await patience(), await patience()]).toEqual([60, 10, 10]);
    probe.mockResolvedValueOnce(json(READY));
    expect([await patience(), await patience(), await patience()]).toEqual([0, 60, 10]);
  });

  it('goes on after a minute when the server answers and only the sample company is missing', async () => {
    probe.mockImplementation(() => Promise.resolve(json({ ...READY, ready: false })));
    const request = vi.fn(() => Promise.resolve(json({})));
    const answer = wake.throughWakeUp(request, false);
    await vi.advanceTimersByTimeAsync(MINUTE - 100);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect((await answer).ok).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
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
    expect(wake.serverAnswered()).toBe(false);
  });
});
