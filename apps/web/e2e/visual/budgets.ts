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

const PHONE_DEMO_ROW =
  'The PNG shows the prototype\u2019s demo-only "Simulate: outside the office zone" row between the zone badge and ' +
  'the button; the app leaves it out, so the button and the cards below sit higher. With that row hidden, the app ' +
  'is within 1% of the prototype (ar-dark, en-light).';

export const DIFF_BUDGETS: Record<string, DiffBudget> = {
  '01-LoginScreen.ar-light': {
    maxPercent: 2.6,
    reason: `${ARABIC_PNG_FONT_BUILD} 1.97%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '02-SignupScreen.ar-light': {
    maxPercent: 2.3,
    reason: `${ARABIC_PNG_FONT_BUILD} 2.12%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '03-EmployeeHome.en-dark': {
    maxPercent: 2.5,
    reason:
      'The EN-dark PNG differs from the prototype HTML itself by 1.69%; the rest is the prototype-only "View as" ' +
      'switcher and phone toggle in the top bar. The app is within 1% of the prototype (en-light, ar-dark).',
  },
  '04-CheckoutConfirm.ar-light': {
    maxPercent: 1.3,
    reason: `${ARABIC_PNG_FONT_BUILD} 0.96%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '05-LeaveRequest.ar-light': {
    maxPercent: 1.8,
    reason: `${ARABIC_PNG_FONT_BUILD} 1.48%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '08-Approvals.ar-light': {
    maxPercent: 1.5,
    reason: `${ARABIC_PNG_FONT_BUILD} 1.21%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '08-Approvals.en-dark': {
    maxPercent: 5.5,
    reason:
      'The EN-dark PNG differs from the prototype HTML itself by 4.98%: its font build is slightly wider, so two ' +
      'names and two date ranges wrap and push the rows below them down. The app is within 1% of the prototype (en-light).',
  },
  '13-RequestDetail.ar-light': {
    maxPercent: 1.3,
    reason: `${ARABIC_PNG_FONT_BUILD} 1.04%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '16-Employees.ar-light': {
    maxPercent: 1.2,
    reason: `${ARABIC_PNG_FONT_BUILD} 0.92%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '22-MobileHome.ar-light': { maxPercent: 6.3, reason: PHONE_DEMO_ROW },
  '22-MobileHome.en-dark': {
    maxPercent: 9.5,
    reason: `${PHONE_DEMO_ROW} In English the row wraps to two lines, so the shift is larger.`,
  },
};

export function budgetFor(key: string): DiffBudget {
  return DIFF_BUDGETS[key] ?? { maxPercent: DEFAULT_DIFF_BUDGET_PERCENT, reason: 'Default target' };
}
