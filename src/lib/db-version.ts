// The database update (migration) this version of the app needs. Batch E-0, 1 Dec 2026.
// Bump it with every new migration in supabase/migrations/, and make that migration
// replace public.app_db_version() with the same number, and add its number to
// public.db_updates (from 0026, batch L-0). The backup version tag
// (backup/format.ts SCHEMA_VERSION) uses this too, so the two can't disagree.
export const DB_VERSION = 39;

/** "0018" style, as the migration files are named. */
export const migrationName = (n: number) => String(n).padStart(4, '0');
