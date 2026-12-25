// For a build whose API may be asleep (VITE_API_SLEEPS=true, a free host): before the first request, and after a long
// quiet time, it asks a harmless address until the server and its demo company answer. Only that question is cut off
// and repeated, so signing in or sending a request never happens twice. Any other build skips all of this.
import { demoStatusSchema } from '@hrflow/shared';
import { create } from 'zustand';

const PROBE_URL = '/api/demo';
/** A sleeping host may hold a request for minutes; a new one finds out sooner that the server is up. */
const CUT_AFTER_MS = 10_000;
const PAUSE_MS = 2_000;
/** An awake server answers sooner than this, and nobody sees a screen that is gone at once. */
const SHOW_AFTER_MS = 1_200;
const GIVE_UP_AFTER_MS = 5 * 60_000;
/** The free host sleeps after 15 quiet minutes. */
const TRUSTED_FOR_MS = 10 * 60_000;
/** What a host answers while the server behind it does not. */
const GATEWAY_STATUSES: readonly number[] = [502, 503, 504];

export type WakeState = 'awake' | 'waking' | 'stuck';

/** What the wake-up screen shows. */
export const useWakeStore = create<{ state: WakeState; tryAgain: () => void }>()(() => ({
  state: 'awake',
  tryAgain: () => undefined,
}));

let lastAnswerAt = -Infinity;
let waking: Promise<void> | undefined;

export function apiMaySleep(): boolean {
  return import.meta.env.VITE_API_SLEEPS === 'true';
}

const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** A host's own page, an error or half an answer all mean "not yet". */
async function isUp(): Promise<boolean> {
  const cut = new AbortController();
  const timer = setTimeout(() => {
    cut.abort();
  }, CUT_AFTER_MS);
  try {
    const response = await fetch(PROBE_URL, { signal: cut.signal, cache: 'no-store' });
    if (!response.ok) return false;
    return demoStatusSchema.parse(await response.json()).ready !== false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function wakeUp(): Promise<void> {
  let giveUpAt = Date.now() + GIVE_UP_AFTER_MS;
  const show = setTimeout(() => {
    useWakeStore.setState({ state: 'waking' });
  }, SHOW_AFTER_MS);
  while (!(await isUp())) {
    if (Date.now() >= giveUpAt) {
      await new Promise<void>((resolve) => {
        useWakeStore.setState({ state: 'stuck', tryAgain: resolve });
      });
      useWakeStore.setState({ state: 'waking' });
      giveUpAt = Date.now() + GIVE_UP_AFTER_MS;
    } else await pause(PAUSE_MS);
  }
  clearTimeout(show);
  lastAnswerAt = Date.now();
  useWakeStore.setState({ state: 'awake' });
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
 * Sends a request once the server is awake. If it fell asleep after all, reading is tried once more; a change is not,
 * because the server may have done it.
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
