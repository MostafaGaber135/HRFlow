// Small schema pieces several contracts share: an Arabic/English name pair and an "All …" filter value.
// optionalFilter(z.uuid()) reads '' or 'all' as "no filter", so a select's "All" option clears it.
import { z } from 'zod';

export const bilingualSchema = z.object({ ar: z.string(), en: z.string() });

export const optionalFilter = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess((value) => (value === '' || value === 'all' ? undefined : value), schema.optional());
