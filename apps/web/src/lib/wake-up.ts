// For a build whose API may be asleep (VITE_API_SLEEPS=true, the live demo): before the first request, and after a long
// quiet time, it asks a harmless address until the server and its sample company answer, for a minute at most. Only that
// question is cut off and repeated, so signing in or sending a request never happens twice. Nothing of its own is on
// screen: the page looks as it does while waiting for any answer. Other builds skip all of this.
import { demoStatusSchema, type DemoStatus } from '@hrflow/shared';

const PROBE_URL = '/api/demo';
/** A sleeping host may hold a request for minutes; a new one finds out sooner that the server is up. */
const CUT_AFTER_MS = 10_000;
const PAUSE_MS = 2_000;
const GIVE_UP_AFTER_MS = 60_000;
/** Once it has given up: some pages ask every minute by themselves and must not keep a dead server busy. */
const GIVE_UP_AGAIN_AFTER_MS = 10_000;
/** After a quiet time as long as this the server may have fallen asleep. */
const TRUSTED_FOR_MS = 10 * 60_000;
/** What a host answers while the server behind it does not. */
const GATEWAY_STATUSES: readonly number[] = [502, 503, 504];

let lastAnswerAt = -Infinity;
let hasGivenUp = false;
let waking: Promise<void> | undefined;

export function apiMaySleep(): boolean {
  return import.meta.env.VITE_API_SLEEPS === 'true';
}

/** False when the last request stayed without an answer, also after asking for a minute. */
export function serverAnswered(): boolean {
  return lastAnswerAt > -Infinity;
}

const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** A host's own page, an error or half an answer are none. */
async function askServer(cutAfter: number): Promise<DemoStatus | undefined> {
  const cut = new AbortController();
  const timer = setTimeout(() => {
    cut.abort();
  }, cutAfter);
  try {
    const response = await fetch(PROBE_URL, { signal: cut.signal, cache: 'no-store' });
    return response.ok ? demoStatusSchema.parse(await response.json()) : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function wakeUp(): Promise<void> {
  const giveUpAt = Date.now() + (hasGivenUp ? GIVE_UP_AGAIN_AFTER_MS : GIVE_UP_AFTER_MS);
  const timeLeft = () => Math.max(0, giveUpAt - Date.now());
  let isUp = false;
  while (timeLeft() > 0) {
    const status = await askServer(Math.min(CUT_AFTER_MS, timeLeft()));
    isUp ||= status !== undefined;
    if (status && status.ready !== false) break;
    await pause(Math.min(PAUSE_MS, timeLeft()));
  }
  // Without its sample company the server still answers, and the sign-in page adds the buttons once it is there.
  lastAnswerAt = isUp ? Date.now() : -Infinity;
  hasGivenUp = !isUp;
  if (!isUp) throw new Error('No answer');
}

/** Everybody who asks meanwhile waits for the same answer. */
function untilAwake(): Promise<void> {
  waking ??= wakeUp().finally(() => {
    waking = undefined;
  });
  return waking;
}

async function answerOf(request: () => Promise<Response>): Promise<Response | undefined> {
  const response = await request().catch(() => undefined);
  if (!response || GATEWAY_STATUSES.includes(response.status)) return undefined;
  lastAnswerAt = Date.now();
  return response;
}

/**
 * Sends a request once the server is awake, and fails when it does not wake up. If it fell asleep after all, reading is
 * tried once more; a change is not, because the server may have done it.
 */
export async function throughWakeUp(
  request: () => Promise<Response>,
  repeatable: boolean,
): Promise<Response> {
  if (waking || Date.now() - lastAnswerAt > TRUSTED_FOR_MS) await untilAwake();
  const response = await answerOf(request);
  if (response) return response;
  lastAnswerAt = -Infinity;
  if (repeatable && navigator.onLine) await untilAwake();
  else if (!repeatable) throw new Error('No answer');
  return request();
}
