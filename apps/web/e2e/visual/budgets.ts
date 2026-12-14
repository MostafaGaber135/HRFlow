// Allowed pixel-diff per visual comparison. The target is under 1%; any entry above it must say why,
// so a looser budget is always a documented, reviewable decision rather than a silent tolerance.
export const DEFAULT_DIFF_BUDGET_PERCENT = 1;

export interface DiffBudget {
  maxPercent: number;
  reason: string;
}

/** Keyed by `<slug>.<theme>` (components) or `<screen>.<locale>-<theme>` (screens, later phases). */
const ARABIC_PNG_FONT_BUILD =
  'The AR-light PNG was captured with a different Arabic font build: the prototype HTML itself, rendered with the ' +
  'self-hosted fonts, differs from this PNG by';

export const DIFF_BUDGETS: Record<string, DiffBudget> = {
  '01-LoginScreen.ar-light': {
    maxPercent: 2.6,
    reason: `${ARABIC_PNG_FONT_BUILD} 1.97%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '02-SignupScreen.ar-light': {
    maxPercent: 2.3,
    reason: `${ARABIC_PNG_FONT_BUILD} 2.12%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '16-Employees.ar-light': {
    maxPercent: 1.2,
    reason: `${ARABIC_PNG_FONT_BUILD} 0.92%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
};

export function budgetFor(key: string): DiffBudget {
  return DIFF_BUDGETS[key] ?? { maxPercent: DEFAULT_DIFF_BUDGET_PERCENT, reason: 'Default target' };
}
