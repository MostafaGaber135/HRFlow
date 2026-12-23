// Remembers, on this device, the reminder a person closed. It comes back when it says something new: another
// leave year, another rule, or a different number of days. const [closed, close] = useDismissedReminder(content);
import { useState } from 'react';
import { useSessionStore } from '@/features/auth/session-store';

const STORAGE_KEY = 'hrflow.closed-leave-reminder';

function readClosed(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function useDismissedReminder(content: string): [boolean, () => void] {
  const userId = useSessionStore((state) => state.session?.user.id ?? '');
  const [closed, setClosed] = useState(readClosed);
  const reminder = `${userId}:${content}`;
  const close = () => {
    setClosed(reminder);
    try {
      localStorage.setItem(STORAGE_KEY, reminder);
    } catch {
      // Storage can be unavailable (private mode); the reminder still closes for this visit.
    }
  };
  return [closed === reminder, close];
}
