// Where is this copy of the app running? (Batch K-0, Dave, 4 Dec 2026.)
// Vercel sets VERCEL_ENV: "production" on the live app, "preview" on a private test
// version (which uses the TEST database). Missing when running on a computer.

/** A private test version on Vercel: shows the "Test version" strip. */
export const isTestVersion = (vercelEnv: string | undefined) => vercelEnv === 'preview';

/**
 * Jobs that touch the real database or the backup store (the nightly backup) run only on
 * the live app: never on a test version, even if a setting there were wrong. On a computer
 * (no VERCEL_ENV) the tests can still call them.
 */
export const liveOrLocal = (env: { VERCEL?: string; VERCEL_ENV?: string }) =>
	env.VERCEL_ENV === 'production' || (!env.VERCEL && !env.VERCEL_ENV);
