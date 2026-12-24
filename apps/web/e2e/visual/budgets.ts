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

const LAW_14_HOME =
  'Phase 10A (leave rules based on Labour Law 14 of 2025): the balance cards show annual, casual and sick leave ' +
  'with the new figures, and sick leave shows the days taken this year instead of a remaining balance.';
const LAW_14_TILES =
  'Phase 10A: the form offers the eight leave types of Law 14 of 2025 (annual, casual, sick, maternity, ' +
  'childbirth day, exam, Hajj, unpaid) in two rows of tiles instead of four, so everything below them moves down.';
const LAW_14_NAMES =
  'Phase 10A: leave types use their full names ("Sick leave" rather than "Leave Sick"), which are wider.';
const LAW_14_ROLES =
  'Phase 10A: a new permission row, "View and edit sensitive details", moves the rows below it down.';

const PHASE_10B_RULES =
  'Phase 10B: the form explains the chosen type\u2019s rules under the tiles (days, what is not counted, and ' +
  '"Based on Law 14/2025, Art. 124, pending legal review"), so the date range and everything below it move down.';
const PHASE_10B_MENU =
  'Phase 10B: the sidebar has a new item, "My balances", under My requests. Nothing else on the screen changed.';

const BALANCE_IMPACT =
  'Asked for later: the approvals table has a "Balance impact" column, so the other columns are narrower ' +
  'and some names and dates wrap.';
const DEPARTMENT_SUMMARY =
  'Asked for later: the department summary card sits under the charts, where the prototype is empty.';
const LINE_MANAGER =
  'Asked for later: the form has a "Line manager" field, so the fields below it move down.';
const GRACE_PERIOD_HELP =
  'Asked for later: the help under the grace period also says where the minutes late count from, which takes a second ' +
  'line and moves the cards below down.';

const REQUIRED_MARKS =
  'Asked for later: required fields have a red star with a legend, and dates are typed as DD/MM/YYYY in one ' +
  'field with a calendar, so the fields move down a little.';
const OFFICE_SWITCH =
  'Asked for later: a switch for the office restriction above the map, and the legend of the required ' +
  'fields, so everything below them moves down.';
const UPCOMING_HOLIDAYS =
  'Asked for later: an "Upcoming holidays" card above the attendance table, and figure cards that say which ' +
  'day they show.';
const REPORT_TABS =
  'Asked for later: the reports page has tabs, one chart per row and one colour family.';
const SIDEBAR_SPACING =
  'Asked for later: more space between the brand and the menu, so the menu items sit a little lower.';

const MY_MONTH_BUTTON =
  'Asked for with payroll: a "My month" button beside "Request leave". In Arabic the two no longer fit beside the ' +
  'greeting on a phone, so everything below moves down by one row.';
const NOTICE_PERIOD =
  'Asked for with payroll: the form shows the notice period of the chosen type under its rules, so the dates move down.';

export const DIFF_BUDGETS: Record<string, DiffBudget> = {
  '14-Reports.ar-light': { maxPercent: 1.8, reason: REPORT_TABS },
  '14-Reports.en-light': { maxPercent: 1.7, reason: REPORT_TABS },
  '17-AddEmployeeDrawer.ar-dark': { maxPercent: 1.8, reason: REQUIRED_MARKS },
  '17-AddEmployeeDrawer.en-light': { maxPercent: 1.9, reason: REQUIRED_MARKS },
  '19-CompanySettings.ar-dark': { maxPercent: 6.6, reason: OFFICE_SWITCH },
  '19-CompanySettings.ar-light': { maxPercent: 3.2, reason: OFFICE_SWITCH },
  '19-CompanySettings.en-light': { maxPercent: 3.8, reason: OFFICE_SWITCH },
  'sidebar.dark': { maxPercent: 1.6, reason: SIDEBAR_SPACING },
  '07-ManagerDashboard.ar-dark': {
    maxPercent: 2.7,
    reason: `${BALANCE_IMPACT} ${UPCOMING_HOLIDAYS}`,
  },
  '07-ManagerDashboard.en-light': { maxPercent: 3.4, reason: BALANCE_IMPACT },
  '08-Approvals.ar-dark': { maxPercent: 1.7, reason: BALANCE_IMPACT },
  '08-Approvals.en-light': { maxPercent: 3.0, reason: BALANCE_IMPACT },
  '14-Reports.ar-dark': { maxPercent: 4.7, reason: `${DEPARTMENT_SUMMARY} ${REPORT_TABS}` },
  '15-AdminDashboard.ar-dark': {
    maxPercent: 2.8,
    reason: `${BALANCE_IMPACT} ${UPCOMING_HOLIDAYS}`,
  },
  '15-AdminDashboard.en-light': { maxPercent: 3.4, reason: BALANCE_IMPACT },
  '17-AddEmployeeDrawer.en-dark': { maxPercent: 2.2, reason: `${LINE_MANAGER} ${REQUIRED_MARKS}` },
  '19-CompanySettings.en-dark': {
    maxPercent: 7.8,
    reason: `${GRACE_PERIOD_HELP} ${OFFICE_SWITCH}`,
  },
  '18-RolesPermissions.ar-light': { maxPercent: 1.4, reason: ARABIC_AUDIT },
  '06-MyRequests.en-dark': { maxPercent: 2.2, reason: FILE_IN_MY_REQUESTS },
  '06-MyRequests.ar-dark': { maxPercent: 2.1, reason: FILE_IN_MY_REQUESTS },
  '17-AddEmployeeDrawer.ar-light': {
    maxPercent: 2.3,
    reason: `${PHONE_WITH_COUNTRY} ${LINE_MANAGER} ${REQUIRED_MARKS}`,
  },
  'element.switch-unchecked.ar-dark': { maxPercent: 33.5, reason: DARK_SWITCH_OFF },
  'element.switch-unchecked.en-dark': { maxPercent: 33.5, reason: DARK_SWITCH_OFF },
  '01-LoginScreen.ar-light': {
    maxPercent: 5.1,
    reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW} ${ARABIC_PNG_FONT_BUILD} 1.97%.`,
  },
  '01-LoginScreen.ar-dark': {
    maxPercent: 3.6,
    reason: `${AUTH_RHYTHM} ${NO_DEMO_ROW} ${REQUIRED_MARKS}`,
  },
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
    maxPercent: 1.4,
    reason: `${LAW_14_HOME} Before it, 1.1% (the bell count and the Arabic font build of the PNG).`,
  },
  '03-EmployeeHome.en-dark': {
    maxPercent: 2.9,
    reason: `${LAW_14_HOME} Before it, 2.5%: the EN-dark PNG differs from the prototype HTML itself by 1.69%.`,
  },
  '04-CheckoutConfirm.ar-light': {
    maxPercent: 1.3,
    reason: `${ARABIC_PNG_FONT_BUILD} 0.96%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '05-LeaveRequest.ar-light': {
    maxPercent: 2.2,
    reason: `${LAW_14_TILES} ${ARABIC_PNG_FONT_BUILD} 1.48%. ${REQUIRED_MARKS}`,
  },
  '07-ManagerDashboard.ar-light': {
    maxPercent: 1.7,
    reason: `${ARABIC_PNG_WITH_DEMO_ROWS} ${UPCOMING_HOLIDAYS}`,
  },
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
  '15-AdminDashboard.ar-light': {
    maxPercent: 1.8,
    reason: `${ARABIC_PNG_WITH_DEMO_ROWS} ${UPCOMING_HOLIDAYS}`,
  },
  '15-AdminDashboard.en-dark': { maxPercent: 5.9, reason: DASHBOARD_PNG_WRAPS },
  '16-Employees.ar-light': {
    maxPercent: 1.2,
    reason: `${ARABIC_PNG_FONT_BUILD} 0.92%; the app is within 1% of the prototype in Arabic (ar-dark).`,
  },
  '20-Notifications.ar-light': {
    maxPercent: 1.6,
    reason: `${ARABIC_PNG_WITH_DEMO_ROWS} ${LAW_14_HOME}`,
  },
  '20-Notifications.en-dark': { maxPercent: 3.0, reason: `${HOME_BEHIND_PANEL} ${LAW_14_HOME}` },
  '21-NotificationsEmpty.ar-light': {
    maxPercent: 1.4,
    reason: `${ARABIC_PNG_WITH_DEMO_ROWS} ${LAW_14_HOME}`,
  },
  '21-NotificationsEmpty.en-dark': {
    maxPercent: 2.9,
    reason: `${HOME_BEHIND_PANEL} ${LAW_14_HOME}`,
  },
  '22-MobileHome.ar-light': { maxPercent: 8.9, reason: `${PHONE_DEMO_ROW} ${MY_MONTH_BUTTON}` },
  '22-MobileHome.ar-dark': { maxPercent: 15.5, reason: MY_MONTH_BUTTON },
  '22-MobileHome.en-light': { maxPercent: 4.2, reason: MY_MONTH_BUTTON },
  '22-MobileHome.en-dark': {
    maxPercent: 13.1,
    reason: `${PHONE_DEMO_ROW} In English the row wraps to two lines, so the shift is larger. ${MY_MONTH_BUTTON}`,
  },
  '05-LeaveRequest.ar-dark': {
    maxPercent: 8.3,
    reason: `${LAW_14_TILES} ${PHASE_10B_RULES} ${NOTICE_PERIOD}`,
  },
  '05-LeaveRequest.en-dark': {
    maxPercent: 9.6,
    reason: `${LAW_14_TILES} ${PHASE_10B_RULES} ${NOTICE_PERIOD}`,
  },
  '14-Reports.en-dark': {
    maxPercent: 4.9,
    reason: `${PHASE_10B_MENU} ${DEPARTMENT_SUMMARY} ${REPORT_TABS}`,
  },
  '05-LeaveRequest.en-light': { maxPercent: 2.1, reason: `${LAW_14_TILES} ${REQUIRED_MARKS}` },
  '13-RequestDetail.en-dark': { maxPercent: 1.2, reason: LAW_14_NAMES },
  '18-RolesPermissions.ar-dark': { maxPercent: 1.3, reason: LAW_14_ROLES },
  '18-RolesPermissions.en-dark': { maxPercent: 1.6, reason: LAW_14_ROLES },
  '18-RolesPermissions.en-light': { maxPercent: 1.2, reason: LAW_14_ROLES },
  '20-Notifications.ar-dark': { maxPercent: 1.2, reason: `${HOME_BEHIND_PANEL} ${LAW_14_HOME}` },
};

export function budgetFor(key: string): DiffBudget {
  return DIFF_BUDGETS[key] ?? { maxPercent: DEFAULT_DIFF_BUDGET_PERCENT, reason: 'Default target' };
}
