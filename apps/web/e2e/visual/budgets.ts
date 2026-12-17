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

const AUTH_RHYTHM =
  'Asked for in phase 9: more space between the heading, tabs, labels, fields, checkbox and button, an eye inside ' +
  'the password field, and real links for the terms. Everything moves a few pixels, nothing else changed.';

const NO_DEMO_ROW =
  'Asked for in phase 9b: the quick demo sign-in row under the card is removed, so the area where the prototype ' +
  'shows it is empty.';

const PHONE_DEMO_ROW =
  'The PNG shows the prototype\u2019s demo-only "Simulate: outside the office zone" row between the zone badge and ' +
  'the button; the app leaves it out, so the button and the cards below sit higher. With that row hidden, the app ' +
  'is within 1% of the prototype (ar-dark, en-light).';

const ARABIC_PNG_WITH_DEMO_ROWS =
  'The AR-light PNG was captured with a different Arabic font build and shows the prototype\u2019s demo-only ' +
  'controls; the app is within 1% of the prototype in Arabic (ar-dark).';

const DASHBOARD_PNG_WRAPS =
  'The EN-dark PNG has a slightly wider font build, so names and dates in the approvals table wrap and push ' +
  'everything below them down; it also shows the demo-only table-state switcher. The app is within 1% of the ' +
  'prototype (en-light).';

const DARK_SWITCH_OFF =
  'Asked for in phase 9b: in the dark theme the grey "off" track looked like the light-indigo "on" one, so off is ' +
  'now an empty track with an outline and a dimmer knob. Only this small crop changes; the light theme is untouched.';

const PHONE_WITH_COUNTRY =
  'Asked for in phase 9b: the mobile field has a country-code picker (Egypt, +20, first) and the example number ' +
  'of the chosen country as its placeholder.';

const ARABIC_AUDIT =
  'Asked for in phase 9b (Arabic audit): the permission "pp.edit" reads "إضافة الموظفين وتعديل بياناتهم" ' +
  'instead of the prototype\'s ungrammatical "إضافة وتعديل الموظفين", a longer line.';

const FILE_IN_MY_REQUESTS =
  'Asked for in phase 9b: a request with a file shows it under its leave type, as a link that opens the file ' +
  'viewer, so that row is taller and the type column a little wider.';

const HOME_BEHIND_PANEL =
  'The home page behind the panel differs as in 03-EmployeeHome.en-dark; the app is within 1% of the prototype ' +
  '(en-light).';

export const DIFF_BUDGETS: Record<string, DiffBudget> = {
  '18-RolesPermissions.ar-light': { maxPercent: 1.4, reason: ARABIC_AUDIT },
  '06-MyRequests.en-dark': { maxPercent: 2.2, reason: FILE_IN_MY_REQUESTS },
  '06-MyRequests.ar-dark': { maxPercent: 2.1, reason: FILE_IN_MY_REQUESTS },
  '17-AddEmployeeDrawer.ar-light': { maxPercent: 1.2, reason: PHONE_WITH_COUNTRY },
  'element.switch-unchecked.ar-dark': { maxPercent: 33.5, reason: DARK_SWITCH_OFF },
  'element.switch-unchecked.en-dark': { maxPercent: 33.5, reason: DARK_SWITCH_OFF },
  '01-LoginScreen.ar-light': {
    maxPercent: 5.1,
    reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW} ${ARABIC_PNG_FONT_BUILD} 1.97%.`,
  },
  '01-LoginScreen.ar-dark': { maxPercent: 3.5, reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW}` },
  '01-LoginScreen.en-dark': { maxPercent: 3.7, reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW}` },
  '01-LoginScreen.en-light': { maxPercent: 3.5, reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW}` },
  '02-SignupScreen.ar-light': {
    maxPercent: 5.5,
    reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW} ${ARABIC_PNG_FONT_BUILD} 2.12%.`,
  },
  '02-SignupScreen.ar-dark': { maxPercent: 4.0, reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW}` },
  '02-SignupScreen.en-dark': { maxPercent: 4.2, reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW}` },
  '02-SignupScreen.en-light': { maxPercent: 4.0, reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW}` },
  '03-EmployeeHome.ar-light': {
    maxPercent: 1.1,
    reason:
      'The count on the bell is smaller and sits on the icon corner with a ring, as asked for in phase 9, which adds ' +
      'to the different Arabic font build of this PNG.',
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
  '07-ManagerDashboard.ar-light': { maxPercent: 1.6, reason: ARABIC_PNG_WITH_DEMO_ROWS },
  '07-ManagerDashboard.en-dark': { maxPercent: 5.8, reason: DASHBOARD_PNG_WRAPS },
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
  '15-AdminDashboard.ar-light': { maxPercent: 1.6, reason: ARABIC_PNG_WITH_DEMO_ROWS },
  '15-AdminDashboard.en-dark': { maxPercent: 5.9, reason: DASHBOARD_PNG_WRAPS },
  '16-Employees.ar-light': {
    maxPercent: 1.2,
    reason: `${ARABIC_PNG_FONT_BUILD} 0.92%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '20-Notifications.ar-light': { maxPercent: 1.3, reason: ARABIC_PNG_WITH_DEMO_ROWS },
  '20-Notifications.en-dark': { maxPercent: 2.5, reason: HOME_BEHIND_PANEL },
  '21-NotificationsEmpty.ar-light': { maxPercent: 1.2, reason: ARABIC_PNG_WITH_DEMO_ROWS },
  '21-NotificationsEmpty.en-dark': { maxPercent: 2.5, reason: HOME_BEHIND_PANEL },
  '22-MobileHome.ar-light': { maxPercent: 6.3, reason: PHONE_DEMO_ROW },
  '22-MobileHome.en-dark': {
    maxPercent: 9.5,
    reason: `${PHONE_DEMO_ROW} In English the row wraps to two lines, so the shift is larger.`,
  },
};

export function budgetFor(key: string): DiffBudget {
  return DIFF_BUDGETS[key] ?? { maxPercent: DEFAULT_DIFF_BUDGET_PERCENT, reason: 'Default target' };
}
