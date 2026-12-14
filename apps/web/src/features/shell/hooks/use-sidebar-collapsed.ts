// Collapsed (72px rail) state of the sidebar, remembered in localStorage like the locale and theme.
// const [collapsed, toggle] = useSidebarCollapsed();
import { useCallback, useState } from 'react';

const STORAGE_KEY = 'hrflow.sidebar-collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Storage can be unavailable (private mode); the toggle still works for this visit.
      }
      return next;
    });
  }, []);
  return [collapsed, toggle];
}
