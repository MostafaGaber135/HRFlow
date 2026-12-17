// Small schema pieces several contracts share: an Arabic/English name pair, an "All …" filter value and the
// department filter, which can also ask for people without a department.
// optionalFilter(z.uuid()) reads '' or 'all' as "no filter", so a select's "All" option clears it.
import { z } from 'zod';

export const bilingualSchema = z.object({ ar: z.string(), en: z.string() });

export const optionalFilter = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess((value) => (value === '' || value === 'all' ? undefined : value), schema.optional());

/** The department filter's choice for people without a department. */
export const NO_DEPARTMENT = 'none';
/** A department id, "none" for people without one, or nothing (everyone). */
export const departmentFilterSchema = optionalFilter(z.union([z.uuid(), z.literal(NO_DEPARTMENT)]));
export type DepartmentFilter = z.output<typeof departmentFilterSchema>;
