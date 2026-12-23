// The first day attendance counts for a person: the latest of their hire date, the day they were added to HRFlow and
// the day the company was created. Nobody could check in before that, so earlier days are never absence.
import { isoDateInTimeZone, type IsoDate } from '@hrflow/shared';
import type { AttendancePolicy } from './attendance-policy.js';
import { toIsoDate } from './day-status.js';

export function trackingStart(
  person: { joinedOn: Date; createdAt: Date },
  { timeZone, companyCreatedOn }: Pick<AttendancePolicy, 'timeZone' | 'companyCreatedOn'>,
): IsoDate {
  const addedOn = isoDateInTimeZone(person.createdAt, timeZone);
  return [toIsoDate(person.joinedOn), addedOn, companyCreatedOn].reduce((latest, date) =>
    date > latest ? date : latest,
  );
}
