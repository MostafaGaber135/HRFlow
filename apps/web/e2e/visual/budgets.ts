// Allowed pixel-diff per visual comparison. The target is under 1%; any entry above it must say why,
// so a looser budget is always a documented, reviewable decision rather than a silent tolerance.
export const DEFAULT_DIFF_BUDGET_PERCENT = 1;

export interface DiffBudget {
  maxPercent: number;
  reason: string;
}

/** Keyed by `<slug>.<theme>` (components) or `<screen>.<locale>-<theme>` (screens, later phases). */
export const DIFF_BUDGETS: Record<string, DiffBudget> = {};

export function budgetFor(key: string): DiffBudget {
  return DIFF_BUDGETS[key] ?? { maxPercent: DEFAULT_DIFF_BUDGET_PERCENT, reason: 'Default target' };
}
