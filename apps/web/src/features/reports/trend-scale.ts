// Scale of the attendance trend: always the whole 0% to 100%, so a small difference looks small, and at most seven
// dates along the bottom.
export const RATE_TICKS = [0, 25, 50, 75, 100];
const MAX_DATE_LABELS = 7;

export function dateTicks(dates: readonly string[]): string[] {
  const step = Math.max(1, Math.ceil(dates.length / MAX_DATE_LABELS));
  return dates.filter((_, index) => index % step === 0);
}
