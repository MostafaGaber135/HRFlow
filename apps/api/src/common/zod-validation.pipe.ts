// Validates a request part (body, query or params) with a shared Zod schema and returns the parsed value.
// Use @Body(new ZodValidationPipe(signInSchema)); failures become VALIDATION_FAILED with field codes only.
import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ApiException } from './api-exception.js';

function fieldCodes(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_';
    fields[path] ??= issue.code;
  }
  return fields;
}

export class ZodValidationPipe<Schema extends z.ZodType> implements PipeTransform<
  unknown,
  z.infer<Schema>
> {
  constructor(private readonly schema: Schema) {}

  transform(value: unknown): z.infer<Schema> {
    const result = this.schema.safeParse(value);
    if (!result.success) throw new ApiException('VALIDATION_FAILED', fieldCodes(result.error));
    return result.data;
  }
}
