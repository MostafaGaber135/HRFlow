// Scale of the attendance trend: four equal steps under 100%, starting at 80% as in the design and lower only
// when the figures need it, and at most seven dates along the bottom.
const LOWEST_BOTTOMS = [80, 60, 40, 20, 0] as const;
const TOP = 100;
const STEPS = 4;
const MAX_DATE_LABELS = 7;

export function rateTicks(rates: readonly number[]): number[] {
  const lowest = Math.min(TOP, ...rates);
  const bottom = LOWEST_BOTTOMS.find((candidate) => candidate <= lowest) ?? 0;
  const step = (TOP - bottom) / STEPS;
  return Array.from({ length: STEPS + 1 }, (_, index) => bottom + index * step);
}

export function dateTicks(dates: readonly string[]): string[] {
  const step = Math.max(1, Math.ceil(dates.length / MAX_DATE_LABELS));
  return dates.filter((_, index) => index % step === 0);
}
