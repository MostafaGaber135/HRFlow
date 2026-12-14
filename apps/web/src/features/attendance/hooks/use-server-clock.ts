// A ticking clock that follows the server, not the device: the offset between the server time in the last
// "today" answer and the device clock is kept, so a wrong phone clock does not change what is shown.
import { useEffect, useState } from 'react';

const TICK_MILLISECONDS = 1000;

export function useServerClock(serverTime: string | undefined): Date | undefined {
  const [now, setNow] = useState<Date | undefined>(undefined);
  useEffect(() => {
    if (!serverTime) return undefined;
    const offset = new Date(serverTime).getTime() - Date.now();
    const tick = () => {
      setNow(new Date(Date.now() + offset));
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, TICK_MILLISECONDS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [serverTime]);
  return now;
}
