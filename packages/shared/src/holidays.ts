// A company's holiday calendar: the days nobody is expected at work, each with an Arabic and an English name.
// Leave day counts, the date pickers and attendance all read it through the work calendar.
//
// Official holidays (Labour Law 14/2025, Art. 129; Minister of Labour decree 294 of 2025, as reported, pending
// legal review): only the seven with a fixed Gregorian date can be added by a button. The rest follow the moon or
// the Coptic calendar and the minister may move any of them to a Thursday or Sunday, so the admin enters them
// each year from the announcement. See docs/LEAVE-LAW.md.
import { z } from 'zod';
import { bilingualSchema } from './common-schemas.js';
import { listDatesInRange, isoDateSchema, type IsoDate } from './working-days.js';

export const HOLIDAY_KINDS = ['official', 'company'] as const;
export type HolidayKind = (typeof HOLIDAY_KINDS)[number];
export const HOLIDAY_NAME_MAX_LENGTH = 80;
/** One entry may cover a few days (an Eid); longer closures are entered in parts, to catch typing slips. */
export const MAX_HOLIDAY_SPAN_DAYS = 7;
export const MAX_HOLIDAY_IMPORT_ROWS = 100;
export const UPCOMING_HOLIDAYS_LIMIT = 5;
export const HOLIDAY_YEARS = { min: 2000, max: 2100 } as const;

const nameSchema = z.string().trim().min(1).max(HOLIDAY_NAME_MAX_LENGTH);
/** Empty takes the Arabic name, as departments do. */
const englishNameSchema = z.string().trim().max(HOLIDAY_NAME_MAX_LENGTH);
const yearSchema = z.coerce.number().int().min(HOLIDAY_YEARS.min).max(HOLIDAY_YEARS.max);

export const holidaySchema = z.object({
  id: z.uuid(),
  date: isoDateSchema,
  name: bilingualSchema,
  kind: z.enum(HOLIDAY_KINDS),
});
export type Holiday = z.infer<typeof holidaySchema>;

export const holidayYearQuerySchema = z.object({ year: yearSchema });
export const holidayListSchema = z.object({
  year: z.number().int(),
  items: z.array(holidaySchema),
});
export type HolidayList = z.infer<typeof holidayListSchema>;

/** A new holiday; `to` makes it several days in a row (each day is its own entry afterwards). */
export const holidayInputSchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema.optional(),
    nameAr: nameSchema,
    nameEn: englishNameSchema,
    kind: z.enum(HOLIDAY_KINDS).default('company'),
  })
  .refine(({ from, to }) => to === undefined || to >= from, { path: ['to'] })
  .refine(({ from, to }) => listDatesInRange(from, to ?? from).length <= MAX_HOLIDAY_SPAN_DAYS, {
    path: ['to'],
    error: 'too_long',
  });
export type HolidayInput = z.input<typeof holidayInputSchema>;

export const holidayUpdateSchema = z.object({
  date: isoDateSchema,
  nameAr: nameSchema,
  nameEn: englishNameSchema,
  kind: z.enum(HOLIDAY_KINDS),
});
export type HolidayUpdate = z.infer<typeof holidayUpdateSchema>;

/** Changing or deleting a holiday inside approved leave is refused until it is sent again with ?confirm=true. */
export const holidayConfirmSchema = z.object({
  confirm: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const officialHolidaysInputSchema = z.object({ year: yearSchema });

export const holidayRowSchema = z.object({
  date: isoDateSchema,
  nameAr: nameSchema,
  nameEn: englishNameSchema,
});
export type HolidayRow = z.infer<typeof holidayRowSchema>;

export const holidayImportSchema = z.object({
  rows: z
    .array(holidayRowSchema)
    .min(1)
    .max(MAX_HOLIDAY_IMPORT_ROWS)
    .refine((rows) => new Set(rows.map((row) => row.date)).size === rows.length, {
      error: 'duplicate_date',
    }),
});
export type HolidayImport = z.infer<typeof holidayImportSchema>;

/** What adding official holidays or importing did: days already in the calendar are left as they are. */
export const holidayBatchResultSchema = z.object({
  added: z.number().int().min(0),
  skipped: z.number().int().min(0),
});
export type HolidayBatchResult = z.infer<typeof holidayBatchResultSchema>;

interface FixedHoliday {
  month: number;
  day: number;
  name: { ar: string; en: string };
}

/** The official holidays with a fixed Gregorian date (decree 294 of 2025, as reported; pending legal review). */
export const EGYPT_FIXED_HOLIDAYS: readonly FixedHoliday[] = [
  { month: 1, day: 7, name: { ar: 'عيد الميلاد المجيد', en: 'Coptic Christmas' } },
  {
    month: 1,
    day: 25,
    name: { ar: 'عيد ثورة 25 يناير وعيد الشرطة', en: 'January 25 Revolution and Police Day' },
  },
  { month: 4, day: 25, name: { ar: 'عيد تحرير سيناء', en: 'Sinai Liberation Day' } },
  { month: 5, day: 1, name: { ar: 'عيد العمال', en: 'Labour Day' } },
  { month: 6, day: 30, name: { ar: 'عيد ثورة 30 يونيو', en: 'June 30 Revolution Day' } },
  { month: 7, day: 23, name: { ar: 'عيد ثورة 23 يوليو', en: 'July 23 Revolution Day' } },
  { month: 10, day: 6, name: { ar: 'عيد القوات المسلحة', en: 'Armed Forces Day' } },
];

/** The official holidays whose dates change every year; the admin enters them from the announcement. */
export const EGYPT_MOVEABLE_HOLIDAYS = [
  'islamicNewYear',
  'prophetsBirthday',
  'eidAlFitr',
  'eidAlAdha',
  'shamElNessim',
] as const;
export type MoveableHoliday = (typeof EGYPT_MOVEABLE_HOLIDAYS)[number];

export const OFFICIAL_HOLIDAYS_BASIS = {
  article: '129',
  decree: '294/2025',
  reviewStatus: 'pending_legal_review',
} as const;

const pad = (value: number) => String(value).padStart(2, '0');

export function fixedOfficialHolidays(year: number): HolidayRow[] {
  return EGYPT_FIXED_HOLIDAYS.map(({ month, day, name }) => ({
    date: `${String(year)}-${pad(month)}-${pad(day)}`,
    nameAr: name.ar,
    nameEn: name.en,
  }));
}

// ---- CSV import: "date,name_ar,name_en", one holiday per line; a header line is optional. ----

export const HOLIDAY_CSV_ERRORS = [
  'invalid_date',
  'missing_name',
  'name_too_long',
  'duplicate_date',
  'too_many_rows',
] as const;
export type HolidayCsvError = (typeof HOLIDAY_CSV_ERRORS)[number];

export interface HolidayCsvResult {
  rows: HolidayRow[];
  /** Line numbers count from 1, as an editor shows them. */
  errors: { line: number; code: HolidayCsvError }[];
}

/** Splits one CSV line; double quotes may wrap a field that holds commas ("" is a quote inside one). */
function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line.charAt(index);
    if (quoted && char === '"' && line[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else field += char;
  }
  return [...fields, field].map((value) => value.trim());
}

function rowProblem(date: string, nameAr: string, nameEn: string): HolidayCsvError | null {
  if (!isoDateSchema.safeParse(date).success) return 'invalid_date';
  if (!nameAr) return 'missing_name';
  if (nameAr.length > HOLIDAY_NAME_MAX_LENGTH || nameEn.length > HOLIDAY_NAME_MAX_LENGTH)
    return 'name_too_long';
  return null;
}

const isHeader = (fields: string[]) => !/^\d/.test(fields[0] ?? '');

export function parseHolidayCsv(text: string): HolidayCsvResult {
  const result: HolidayCsvResult = { rows: [], errors: [] };
  const seen = new Set<IsoDate>();
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const [date = '', nameAr = '', nameEn = ''] = splitCsvLine(line);
    if (index === 0 && isHeader([date])) return;
    const problem =
      rowProblem(date, nameAr, nameEn) ??
      (seen.has(date) ? 'duplicate_date' : null) ??
      (result.rows.length >= MAX_HOLIDAY_IMPORT_ROWS ? 'too_many_rows' : null);
    if (problem) {
      result.errors.push({ line: index + 1, code: problem });
      return;
    }
    seen.add(date);
    result.rows.push({ date, nameAr, nameEn });
  });
  return result;
}

/** Holidays as the work calendar wants them: sorted, without repeats. */
export const holidayDates = (holidays: readonly { date: IsoDate }[]): IsoDate[] =>
  [...new Set(holidays.map((holiday) => holiday.date))].sort();
