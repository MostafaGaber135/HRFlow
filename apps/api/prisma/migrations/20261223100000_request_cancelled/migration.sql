-- A pending request its owner withdrew. On its own: a new enum value cannot be used in the migration that adds it.
ALTER TYPE "RequestStatus" ADD VALUE 'cancelled';
