// The signed-in session (access token + user) in memory only, never in localStorage, so XSS cannot lift it
// from storage. Cross-cutting client state, hence Zustand; read it with useSessionStore(selector).
import type { Session } from '@hrflow/shared';
import { create } from 'zustand';

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

interface SessionState {
  session: Session | null;
  status: SessionStatus;
  setSession: (session: Session) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  session: null,
  status: 'unknown',
  setSession: (session) => {
    set({ session, status: 'authenticated' });
  },
  clearSession: () => {
    set({ session: null, status: 'anonymous' });
  },
}));
