// Keeps several tabs of one browser on the same session. They share the refresh cookie, so they take turns renewing
// it, and a tab whose person signed out or changed elsewhere reloads, which drops everything it held in memory.
import type { SessionUser } from '@hrflow/shared';
import { useSessionStore } from './session-store';

const CHANNEL_NAME = 'hrflow-session';
const REFRESH_LOCK = 'hrflow-refresh';

/** The signed-in person's id, or null after signing out. */
type SessionMessage = SessionUser['id'] | null;

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

export function reloadPage(): void {
  window.location.reload();
}

/** True when this tab shows somebody other than `userId`. A tab without a session has nothing to protect. */
export function showsSomeoneElse(userId: SessionMessage): boolean {
  const shown = useSessionStore.getState().session?.user.id;
  return shown !== undefined && shown !== userId;
}

/** Tells the other tabs who is signed in now. */
export function announceSession(userId: SessionMessage): void {
  channel?.postMessage(userId);
}

/** Called once when the app starts. */
export function followOtherTabs(onChanged: () => void = reloadPage): void {
  channel?.addEventListener('message', ({ data }: MessageEvent<SessionMessage>) => {
    if (showsSomeoneElse(data)) onChanged();
  });
}

/** One tab at a time. Browsers without locks rely on the server forgiving an immediate repeat. */
export function inTurn<Result>(renew: () => Promise<Result>): Promise<Result> {
  // Missing outside https and localhost, whatever the DOM types say.
  const locks = navigator.locks as LockManager | undefined;
  return locks ? locks.request(REFRESH_LOCK, renew) : renew();
}
