// Command line of `pnpm jobs:run`: which job, for which company, and the moment it should believe it is. Without
// --at it picks a moment at which the job has something to do.
import { parseArgs } from 'node:util';
import {
  isWorkingDay,
  isoDateInTimeZone,
  minutesSinceMidnight,
  yearOf,
  zonedTimeToUtc,
  type IsoDate,
} from '@hrflow/shared';
import type { Company } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import { addDays } from '../src/attendance/day-status.js';

const JOB_BY_WORD = {
  reminder: 'check-in-reminder',
  'monthly-report': 'monthly-report',
  'carry-over': 'leave-carry-over',
} as const;
export type JobName = (typeof JOB_BY_WORD)[keyof typeof JOB_BY_WORD];

const DEMO_ADMIN_EMAIL = 'hoda.fathy@nile-tech.example';
const MOMENT = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/;
const USAGE = `Usage: pnpm jobs:run <${Object.keys(JOB_BY_WORD).join(' | ')}> [--at "YYYY-MM-DD HH:MM"] [--again] [--email admin@company]`;
const MINUTES_BEFORE_WORK = 5;
const MILLISECONDS_PER_MINUTE = 60_000;

export interface JobOptions {
  job: JobName;
  companyId: string;
  companyName: string;
  timeZone: string;
  at: Date;
  again: boolean;
}

function isJobWord(word: string | undefined): word is keyof typeof JOB_BY_WORD {
  return word !== undefined && word in JOB_BY_WORD;
}

function nextWorkingDay(from: IsoDate, workingWeekdays: number[]): IsoDate {
  let day = from;
  while (!isWorkingDay(day, { workingWeekdays, holidays: [] })) day = addDays(day, 1);
  return day;
}

function usefulMoment(job: JobName, company: Company): Date {
  const now = new Date();
  const today = isoDateInTimeZone(now, company.timeZone);
  if (job === 'monthly-report') return now;
  if (job === 'leave-carry-over')
    return zonedTimeToUtc(`${String(yearOf(today) + 1)}-01-01`, '00:05', company.timeZone);
  const day = nextWorkingDay(today, company.workingWeekdays);
  const start = zonedTimeToUtc(day, company.workStart, company.timeZone);
  const early = Math.min(MINUTES_BEFORE_WORK, minutesSinceMidnight(company.workStart));
  return new Date(start.getTime() - early * MILLISECONDS_PER_MINUTE);
}

export async function readOptions(prisma: PrismaService, args: string[]): Promise<JobOptions> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      at: { type: 'string' },
      again: { type: 'boolean', default: false },
      email: { type: 'string', default: DEMO_ADMIN_EMAIL },
    },
  });
  const [word] = positionals;
  if (!isJobWord(word)) throw new Error(USAGE);
  const user = await prisma.user.findUnique({
    where: { email: values.email },
    include: { company: true },
  });
  if (!user) throw new Error(`No user ${values.email}. Run pnpm db:seed, or pass --email.`);
  const { company } = user;
  const moment = values.at === undefined ? undefined : MOMENT.exec(values.at);
  if (moment === null) throw new Error(USAGE);
  const job = JOB_BY_WORD[word];
  return {
    job,
    companyId: company.id,
    companyName: company.nameEn,
    timeZone: company.timeZone,
    at: moment
      ? zonedTimeToUtc(moment[1] ?? '', moment[2] ?? '', company.timeZone)
      : usefulMoment(job, company),
    again: values.again,
  };
}
