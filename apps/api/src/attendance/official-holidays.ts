// Official public holidays: the days the State declares, which every company in Egypt observes. Phase 10B fills this
// in from the yearly decrees; until then it returns none and only the company's own holidays (Company settings)
// count. Whatever it returns joins the work calendar, so leave days and attendance skip it without other changes.
import type { IsoDate } from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

export function loadOfficialHolidays(_db: TenantTransaction): Promise<IsoDate[]> {
  return Promise.resolve([]);
}
