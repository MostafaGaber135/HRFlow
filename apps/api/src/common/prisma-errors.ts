// Recognises Prisma errors the API turns into its own codes, e.g. a unique email -> EMAIL_TAKEN.
// isUniqueViolation(error) is true for P2002 (a unique constraint refused the write); isMissingRecord(error) for
// P2025 (the row to change no longer matches).
import { Prisma } from '../generated/prisma/client.js';

const UNIQUE_VIOLATION = 'P2002';
const MISSING_RECORD = 'P2025';

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

export function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === MISSING_RECORD;
}
