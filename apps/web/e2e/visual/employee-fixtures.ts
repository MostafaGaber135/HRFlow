// The design's sample company as the employees API would return it: the 13 people of HRFlowApp (taken from the
// API seed data), with ids chosen so each avatar gets the same colour the prototype gives that person.
import {
  DEFAULT_DEPARTMENTS,
  formatEmployeeNumber,
  type DepartmentRow,
  type EmployeeFormOptions,
  type EmployeeList,
  type EmployeeRow,
  type EmployeeSensitive,
  type LeaveAccountView,
} from '@hrflow/shared';
import { EMAIL_DOMAIN, EMPLOYEES } from '../../../api/src/demo/data/sample-data';
import { toneFromSeed } from '../../src/components/ui/avatar';
import { SAMPLE_ROLES } from './sample-roles';

const AVATAR_TONES = 5;
const HEX_RADIX = 16;
const ID_SUFFIX_LENGTH = 12;

/** HRFlowApp's `hash`, behind its avatar colours and its report figures. */
export function prototypeHash(text: string): number {
  let hash = 7;
  for (const character of text) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash;
}

/** The prototype colours an avatar by hash(personKey) % 5. */
function prototypeTone(key: string): number {
  return prototypeHash(key) % AVATAR_TONES;
}

/** A stable uuid for the person whose avatar colour matches the prototype's. */
function idWithTone(index: number, tone: number): string {
  for (let attempt = 0; ; attempt += 1) {
    const suffix = (index * 1000 + attempt).toString(HEX_RADIX).padStart(ID_SUFFIX_LENGTH, '0');
    const id = `00000000-0000-4000-9000-${suffix}`;
    if (toneFromSeed(id) === tone) return id;
  }
}

const departmentIds = Object.keys(DEFAULT_DEPARTMENTS);
export const departmentId = (code: string) =>
  `00000000-0000-4000-a000-${String(departmentIds.indexOf(code) + 1).padStart(ID_SUFFIX_LENGTH, '0')}`;

export const SAMPLE_FORM_OPTIONS: EmployeeFormOptions = {
  departments: departmentIds.map((code) => ({
    id: departmentId(code),
    name: DEFAULT_DEPARTMENTS[code] ?? { ar: code, en: code },
  })),
  roles: SAMPLE_ROLES.map((role) => ({ id: role.id, key: role.key, name: role.name })),
  managers: EMPLOYEES.filter((person) => person.role !== 'employee').map((person) => ({
    id: sampleEmployeeId(person.key),
    name: person.name,
  })),
};

/** The fixture id of a sample person ('e1' … 'e13'), shared by every mocked list so avatars keep one colour. */
/** Company settings' department list: the sample departments with how many sample people are in each. */
export const SAMPLE_DEPARTMENT_ROWS: DepartmentRow[] = SAMPLE_FORM_OPTIONS.departments.map(
  (department, index) => ({ ...department, employees: [4, 3, 2, 2, 1, 1][index] ?? 0 }),
);

export function sampleEmployeeId(key: string): string {
  const index = EMPLOYEES.findIndex((person) => person.key === key);
  return idWithTone(index, prototypeTone(key));
}

function managerOf(key: string | null): EmployeeRow['manager'] {
  const manager = EMPLOYEES.find((person) => person.key === key);
  return manager ? { id: sampleEmployeeId(manager.key), name: manager.name } : null;
}

const SAMPLE_EMPLOYEES: EmployeeRow[] = EMPLOYEES.map((person, index) => {
  const role = SAMPLE_ROLES.find((candidate) => candidate.key === person.role) ?? SAMPLE_ROLES[0];
  if (!role) throw new Error('Sample roles are missing');
  return {
    id: sampleEmployeeId(person.key),
    name: person.name,
    email: `${person.emailLocalPart}@${EMAIL_DOMAIN}`,
    phone: person.phone,
    employeeNumber: formatEmployeeNumber(index + 1),
    department: {
      id: departmentId(person.department),
      name: DEFAULT_DEPARTMENTS[person.department] ?? person.name,
    },
    role: { id: role.id, key: role.key, name: role.name },
    status: person.active ? 'active' : 'inactive',
    // Not marked, so the screens stay comparable to the prototype, which has no owner badge (flows cover it).
    isOwner: false,
    inviteExpiresAt: null,
    joinedOn: person.joinedOn,
    jobTitle: null,
    manager: managerOf(person.managerKey),
  };
});

export const SAMPLE_EMPLOYEE_LIST: EmployeeList = {
  items: SAMPLE_EMPLOYEES,
  total: SAMPLE_EMPLOYEES.length,
  companyTotal: SAMPLE_EMPLOYEES.length,
  viewerIsOwner: false,
};

/** Nothing recorded yet: every detail is optional and unknown until HR fills it in. */
export const SAMPLE_SENSITIVE: EmployeeSensitive = {
  birthDate: null,
  gender: null,
  disability: null,
  hardship: null,
  priorServiceMonths: null,
};

/** A person hired in 2023: the standard 21 days this leave year, 10 of them used. */
export const SAMPLE_LEAVE_ACCOUNT: LeaveAccountView = {
  currentYear: 2026,
  annualStartsOn: null,
  available: 11,
  toSettle: 0,
  overdrawn: 0,
  years: [
    {
      year: 2026,
      entitlementDays: 21,
      tier: 'standard',
      proration: null,
      carriedOverDays: 0,
      adjustedDays: 0,
      usedDays: 10,
      leftDays: 11,
      expired: false,
    },
  ],
  adjustments: [],
};
