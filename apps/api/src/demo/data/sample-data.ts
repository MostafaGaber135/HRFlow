// Sample tenant from the design (docs/design/screens.md and the HRFlowApp prototype seed).
// Keys like 'e1' only link rows inside the seed; the database generates its own UUIDs.
import {
  DEFAULT_DEPARTMENTS,
  type Bilingual,
  type LeaveTypeKey,
  type RequestStatus,
  type RoleKey,
} from '@hrflow/shared';

export type { Bilingual };

export const DEMO_TODAY = '2026-12-14';
export const DEMO_CLOCK_START = '08:52';
export const DEMO_YEAR = 2026;
export const ATTENDANCE_HISTORY_DAYS = 95;
export const NEXT_REQUEST_NUMBER = 1056;
export const EMAIL_DOMAIN = 'nile-tech.example';

export const COMPANY = {
  name: { ar: 'شركة النيل للحلول التقنية', en: 'Nile Tech Solutions' },
  address: { ar: 'شارع النموذج، القاهرة', en: 'Sample Street, Cairo' },
  /** Approximate point in Sample Street; the design only shows an illustration. */
  officeLatitude: 30.0074,
  officeLongitude: 31.4913,
} as const;

/** The sample company uses the default departments every company starts with. */
export const DEPARTMENTS = DEFAULT_DEPARTMENTS;

export const HOLIDAYS: { date: string; name: Bilingual }[] = [
  { date: '2027-01-07', name: { ar: 'عيد الميلاد المجيد', en: 'Coptic Christmas' } },
  { date: '2027-01-25', name: { ar: 'عيد ثورة 25 يناير', en: 'January 25 Revolution Day' } },
];

/** Today's state for the demo morning: present/late with arrival time, or absent/leave/none. */
export type TodayState =
  { status: 'present' | 'late'; checkIn: string } | { status: 'absent' | 'leave' | 'none' };

export interface SampleEmployee {
  key: string;
  name: Bilingual;
  jobTitle: Bilingual;
  emailLocalPart: string;
  department: keyof typeof DEPARTMENTS;
  role: RoleKey;
  managerKey: string | null;
  phone: string;
  joinedOn: string;
  active: boolean;
  today: TodayState;
}

/** Shown instead of the stored name of a sample request's file, in the language on screen. */
export const SAMPLE_FILE_NAME: Bilingual = { ar: 'تقرير طبي.pdf', en: 'medical-report.pdf' };

const IT_MANAGER = 'e2';
const COMPANY_ADMIN = 'e8';

export const EMPLOYEES: SampleEmployee[] = [
  {
    key: 'e1',
    name: { ar: 'أحمد محمد', en: 'Ahmed Mohamed' },
    jobTitle: { ar: 'مطور واجهات', en: 'Front-end Developer' },
    emailLocalPart: 'ahmed.mohamed',
    department: 'it',
    role: 'employee',
    managerKey: IT_MANAGER,
    phone: '+201000000001',
    joinedOn: '2023-03-12',
    active: true,
    today: { status: 'none' },
  },
  {
    key: 'e2',
    name: { ar: 'سارة علي', en: 'Sara Ali' },
    jobTitle: { ar: 'مديرة تقنية المعلومات', en: 'IT Manager' },
    emailLocalPart: 'sara.ali',
    department: 'it',
    role: 'manager',
    managerKey: COMPANY_ADMIN,
    phone: '+201000000005',
    joinedOn: '2021-09-01',
    active: true,
    today: { status: 'present', checkIn: '08:41' },
  },
  {
    key: 'e3',
    name: { ar: 'محمود حسن', en: 'Mahmoud Hassan' },
    jobTitle: { ar: 'مهندس شبكات', en: 'Network Engineer' },
    emailLocalPart: 'mahmoud.hassan',
    department: 'it',
    role: 'employee',
    managerKey: IT_MANAGER,
    phone: '+201000000006',
    joinedOn: '2022-05-23',
    active: true,
    today: { status: 'late', checkIn: '09:34' },
  },
  {
    key: 'e4',
    name: { ar: 'منى إبراهيم', en: 'Mona Ibrahim' },
    jobTitle: { ar: 'محللة نظم', en: 'Systems Analyst' },
    emailLocalPart: 'mona.ibrahim',
    department: 'it',
    role: 'employee',
    managerKey: IT_MANAGER,
    phone: '+201100000010',
    joinedOn: '2022-11-06',
    active: true,
    today: { status: 'leave' },
  },
  {
    key: 'e5',
    name: { ar: 'كريم عبد الله', en: 'Karim Abdallah' },
    jobTitle: { ar: 'مندوب مبيعات', en: 'Sales Representative' },
    emailLocalPart: 'karim.abdallah',
    department: 'sales',
    role: 'employee',
    managerKey: COMPANY_ADMIN,
    phone: '+201100000011',
    joinedOn: '2024-01-14',
    active: true,
    today: { status: 'absent' },
  },
  {
    key: 'e6',
    name: { ar: 'نورهان سمير', en: 'Nourhan Samir' },
    jobTitle: { ar: 'أخصائية خدمة عملاء', en: 'Customer Support Specialist' },
    emailLocalPart: 'nourhan.samir',
    department: 'cs',
    role: 'employee',
    managerKey: COMPANY_ADMIN,
    phone: '+201100000012',
    joinedOn: '2023-08-02',
    active: true,
    today: { status: 'leave' },
  },
  {
    key: 'e7',
    name: { ar: 'يوسف طارق', en: 'Youssef Tarek' },
    jobTitle: { ar: 'مسؤول عمليات', en: 'Operations Officer' },
    emailLocalPart: 'youssef.tarek',
    department: 'ops',
    role: 'employee',
    managerKey: COMPANY_ADMIN,
    phone: '+201100000013',
    joinedOn: '2020-02-17',
    active: true,
    today: { status: 'present', checkIn: '08:30' },
  },
  {
    key: 'e8',
    name: { ar: 'هدى فتحي', en: 'Hoda Fathy' },
    jobTitle: { ar: 'مديرة الموارد البشرية', en: 'HR Director' },
    emailLocalPart: 'hoda.fathy',
    department: 'hr',
    role: 'admin',
    managerKey: null,
    phone: '+201200000014',
    joinedOn: '2019-06-09',
    active: true,
    today: { status: 'present', checkIn: '08:45' },
  },
  {
    key: 'e9',
    name: { ar: 'عمر خالد', en: 'Omar Khaled' },
    jobTitle: { ar: 'فني دعم', en: 'Support Technician' },
    emailLocalPart: 'omar.khaled',
    department: 'it',
    role: 'employee',
    managerKey: IT_MANAGER,
    phone: '+201200000015',
    joinedOn: '2024-04-28',
    active: true,
    today: { status: 'absent' },
  },
  {
    key: 'e10',
    name: { ar: 'ليلى مصطفى', en: 'Laila Mostafa' },
    jobTitle: { ar: 'محاسبة', en: 'Accountant' },
    emailLocalPart: 'laila.mostafa',
    department: 'fin',
    role: 'employee',
    managerKey: COMPANY_ADMIN,
    phone: '+201200000016',
    joinedOn: '2021-12-05',
    active: true,
    today: { status: 'present', checkIn: '08:49' },
  },
  {
    key: 'e11',
    name: { ar: 'ياسمين عادل', en: 'Yasmin Adel' },
    jobTitle: { ar: 'مختبرة برمجيات', en: 'Software Tester' },
    emailLocalPart: 'yasmin.adel',
    department: 'it',
    role: 'employee',
    managerKey: IT_MANAGER,
    phone: '+201200000017',
    joinedOn: '2023-10-19',
    active: true,
    today: { status: 'present', checkIn: '08:47' },
  },
  {
    key: 'e12',
    name: { ar: 'طارق منصور', en: 'Tarek Mansour' },
    jobTitle: { ar: 'مطور خوادم', en: 'Back-end Developer' },
    emailLocalPart: 'tarek.mansour',
    department: 'it',
    role: 'employee',
    managerKey: IT_MANAGER,
    phone: '+201000000007',
    joinedOn: '2024-07-01',
    active: true,
    today: { status: 'present', checkIn: '08:55' },
  },
  {
    key: 'e13',
    name: { ar: 'حسام رمضان', en: 'Hossam Ramadan' },
    jobTitle: { ar: 'مندوب مبيعات', en: 'Sales Representative' },
    emailLocalPart: 'hossam.ramadan',
    department: 'sales',
    role: 'employee',
    managerKey: COMPANY_ADMIN,
    phone: '+201000000008',
    joinedOn: '2022-03-30',
    active: false,
    today: { status: 'none' },
  },
];

/** Days already used this year. Ahmed's values come from the design; everyone else uses the prototype default. */
/** Days taken before the sample requests. Annual and casual days are charged to the annual account row
 *  (Law 14 of 2025, Art. 127); sick days count from approved requests, so their figure is kept for the design only. */
export const USED_LEAVE_DAYS: Record<string, Partial<Record<LeaveTypeKey, number>>> = {
  e1: { annual: 7, sick: 2, casual: 3 },
};
export const DEFAULT_USED_LEAVE_DAYS: Partial<Record<LeaveTypeKey, number>> = {
  annual: 4,
  sick: 1,
  casual: 2,
};

export type AuditEvent = 'created' | 'submitted' | 'approved' | 'rejected' | 'commented';

export interface SampleRequest {
  code: string;
  employeeKey: string;
  type: LeaveTypeKey;
  from: string;
  to: string;
  reason: Bilingual;
  status: RequestStatus;
  attachmentName: string | null;
  /** Local Cairo time 'YYYY-MM-DD HH:MM'. */
  audit: { at: string; byKey: string; event: AuditEvent }[];
  comments: { byKey: string; text: Bilingual; at: string }[];
}

export const LEAVE_REQUESTS: SampleRequest[] = [
  {
    code: 'R-1051',
    employeeKey: 'e1',
    type: 'casual',
    from: '2026-12-20',
    to: '2026-12-20',
    reason: { ar: 'موعد في الشهر العقاري', en: 'Appointment at the notary office' },
    status: 'pending',
    attachmentName: null,
    audit: [
      { at: '2026-12-13 16:02', byKey: 'e1', event: 'created' },
      { at: '2026-12-13 16:04', byKey: 'e1', event: 'submitted' },
    ],
    comments: [],
  },
  {
    code: 'R-1052',
    employeeKey: 'e3',
    type: 'sick',
    from: '2026-12-15',
    to: '2026-12-16',
    reason: { ar: 'التهاب في الحلق', en: 'Throat infection' },
    status: 'pending',
    attachmentName: SAMPLE_FILE_NAME.en,
    audit: [
      { at: '2026-12-14 07:55', byKey: 'e3', event: 'created' },
      { at: '2026-12-14 07:56', byKey: 'e3', event: 'submitted' },
    ],
    comments: [],
  },
  {
    code: 'R-1053',
    employeeKey: 'e11',
    type: 'annual',
    from: '2026-12-22',
    to: '2026-12-24',
    reason: { ar: 'رحلة عائلية إلى الأقصر', en: 'Family trip to Luxor' },
    status: 'pending',
    attachmentName: null,
    audit: [
      { at: '2026-12-12 11:20', byKey: 'e11', event: 'created' },
      { at: '2026-12-12 11:21', byKey: 'e11', event: 'submitted' },
    ],
    comments: [],
  },
  {
    code: 'R-1054',
    employeeKey: 'e9',
    type: 'casual',
    from: '2026-12-17',
    to: '2026-12-17',
    reason: { ar: 'إنهاء إجراءات حكومية', en: 'Government paperwork' },
    status: 'pending',
    attachmentName: null,
    audit: [
      { at: '2026-12-13 09:30', byKey: 'e9', event: 'created' },
      { at: '2026-12-13 09:31', byKey: 'e9', event: 'submitted' },
    ],
    comments: [],
  },
  {
    code: 'R-1055',
    employeeKey: 'e12',
    type: 'annual',
    from: '2026-12-28',
    to: '2026-12-30',
    reason: { ar: 'إجازة نهاية العام', en: 'Year-end break' },
    status: 'pending',
    attachmentName: null,
    audit: [
      { at: '2026-12-10 14:05', byKey: 'e12', event: 'created' },
      { at: '2026-12-10 14:06', byKey: 'e12', event: 'submitted' },
    ],
    comments: [],
  },
  {
    code: 'R-1042',
    employeeKey: 'e1',
    type: 'annual',
    from: '2026-12-08',
    to: '2026-12-09',
    reason: { ar: 'ظروف عائلية', en: 'Family matters' },
    status: 'approved',
    attachmentName: null,
    audit: [
      { at: '2026-12-02 10:14', byKey: 'e1', event: 'created' },
      { at: '2026-12-02 10:16', byKey: 'e1', event: 'submitted' },
      { at: '2026-12-03 09:12', byKey: 'e2', event: 'approved' },
    ],
    comments: [
      {
        byKey: 'e2',
        text: { ar: 'موافق، إجازة سعيدة.', en: 'Approved — enjoy your time off.' },
        at: '2026-12-03 09:12',
      },
    ],
  },
  {
    code: 'R-1038',
    employeeKey: 'e1',
    type: 'sick',
    from: '2026-11-22',
    to: '2026-11-22',
    reason: { ar: 'نزلة برد حادة', en: 'Severe cold' },
    status: 'approved',
    attachmentName: SAMPLE_FILE_NAME.en,
    audit: [
      { at: '2026-11-22 07:40', byKey: 'e1', event: 'created' },
      { at: '2026-11-22 07:41', byKey: 'e1', event: 'submitted' },
      { at: '2026-11-22 08:05', byKey: 'e2', event: 'approved' },
    ],
    comments: [],
  },
  {
    code: 'R-1033',
    employeeKey: 'e1',
    type: 'annual',
    from: '2026-11-10',
    to: '2026-11-11',
    reason: { ar: 'سفر شخصي', en: 'Personal travel' },
    status: 'rejected',
    attachmentName: null,
    audit: [
      { at: '2026-11-03 12:30', byKey: 'e1', event: 'created' },
      { at: '2026-11-03 12:31', byKey: 'e1', event: 'submitted' },
      { at: '2026-11-04 10:02', byKey: 'e2', event: 'rejected' },
    ],
    comments: [
      {
        byKey: 'e2',
        text: {
          ar: 'نعتذر، الفريق في فترة تسليم المشروع. يُرجى اختيار موعد آخر.',
          en: 'Sorry — the team is in a delivery crunch. Please pick another date.',
        },
        at: '2026-11-04 10:02',
      },
    ],
  },
  // Not listed in the prototype: they back the "on leave" status the design shows for Mona and Nourhan today.
  {
    code: 'R-1046',
    employeeKey: 'e4',
    type: 'annual',
    from: '2026-12-14',
    to: '2026-12-15',
    reason: { ar: 'ظروف عائلية', en: 'Family matters' },
    status: 'approved',
    attachmentName: null,
    audit: [
      { at: '2026-12-07 10:00', byKey: 'e4', event: 'created' },
      { at: '2026-12-07 10:01', byKey: 'e4', event: 'submitted' },
      { at: '2026-12-08 09:30', byKey: 'e2', event: 'approved' },
    ],
    comments: [],
  },
  {
    code: 'R-1047',
    employeeKey: 'e6',
    type: 'casual',
    from: '2026-12-14',
    to: '2026-12-14',
    reason: { ar: 'ظرف طارئ', en: 'Personal emergency' },
    status: 'approved',
    attachmentName: null,
    audit: [
      { at: '2026-12-10 12:00', byKey: 'e6', event: 'created' },
      { at: '2026-12-10 12:01', byKey: 'e6', event: 'submitted' },
      { at: '2026-12-10 15:20', byKey: 'e8', event: 'approved' },
    ],
    comments: [],
  },
];

export interface SampleNotification {
  recipientKey: string;
  messageKey: string;
  params: Record<string, string | number>;
  /** Employee keys inside params that must be replaced by real user ids. */
  employeeParams?: string[];
  tone: 'info' | 'success' | 'warning' | 'danger';
  requestCode: string | null;
  at: string;
  read: boolean;
}

export const NOTIFICATIONS: SampleNotification[] = [
  {
    recipientKey: 'e1',
    messageKey: 'attendance.checkInReminder',
    params: { deadline: '09:15' },
    tone: 'info',
    requestCode: null,
    at: '2026-12-14 08:52',
    read: false,
  },
  {
    recipientKey: 'e1',
    messageKey: 'leave.commented',
    params: { actorId: 'e2', requestCode: 'R-1042' },
    employeeParams: ['actorId'],
    tone: 'info',
    requestCode: 'R-1042',
    at: '2026-12-03 09:12',
    read: true,
  },
  {
    recipientKey: 'e1',
    messageKey: 'leave.approved',
    params: { leaveType: 'annual', requestCode: 'R-1042' },
    tone: 'success',
    requestCode: 'R-1042',
    at: '2026-12-03 09:12',
    read: true,
  },
  {
    recipientKey: 'e2',
    messageKey: 'leave.submitted',
    params: { actorId: 'e3', leaveType: 'sick', requestCode: 'R-1052' },
    employeeParams: ['actorId'],
    tone: 'warning',
    requestCode: 'R-1052',
    at: '2026-12-14 07:56',
    read: false,
  },
  {
    recipientKey: 'e2',
    messageKey: 'leave.submitted',
    params: { actorId: 'e1', leaveType: 'casual', requestCode: 'R-1051' },
    employeeParams: ['actorId'],
    tone: 'warning',
    requestCode: 'R-1051',
    at: '2026-12-13 16:04',
    read: false,
  },
  {
    recipientKey: 'e2',
    messageKey: 'attendance.lateCheckIn',
    params: { actorId: 'e3', time: '09:34' },
    employeeParams: ['actorId'],
    tone: 'info',
    requestCode: null,
    at: '2026-12-14 08:32',
    read: false,
  },
  {
    recipientKey: 'e8',
    messageKey: 'employees.joined',
    params: { count: 3 },
    tone: 'info',
    requestCode: null,
    at: '2026-12-14 08:00',
    read: false,
  },
  {
    recipientKey: 'e8',
    messageKey: 'policy.leaveUpdated',
    params: { leaveType: 'annual', days: 21 },
    tone: 'success',
    requestCode: null,
    at: '2026-12-11 10:00',
    read: true,
  },
];

/** Prototype overrides for Ahmed's December calendar (everything else is generated). */
export const AHMED_CALENDAR_OVERRIDES: Record<string, 'present' | 'late' | 'absent'> = {
  '2026-12-01': 'present',
  '2026-12-02': 'present',
  '2026-12-03': 'late',
  '2026-12-06': 'present',
  '2026-12-07': 'present',
  '2026-12-10': 'present',
  '2026-12-13': 'absent',
};
