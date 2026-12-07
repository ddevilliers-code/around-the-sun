// Batch M-0 (Dave, 7 Dec 2026): the nightly backup runs from a Vercel Schedule (not the old
// Cron job, which would make it run twice), and the GitHub checks only ever touch the TEST project.
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { testEnv } from './test-supabase.ts';

describe('Nightly backup schedule (vercel.json)', () => {
	const cfg = JSON.parse(readFileSync('vercel.json', 'utf8'));
	it('is one Schedule, nightly, GET to the backup route', () => {
		expect(cfg.schedules['nightly-backup']).toEqual({ schedule: '0 16 * * *', path: '/api/cron/backup', requestMethod: 'GET' });
		expect(existsSync('src/routes/api/cron/backup/+server.ts')).toBe(true);
		expect(readFileSync('src/routes/api/cron/backup/+server.ts', 'utf8')).toMatch(/export const GET/);
	});
	it('the old Cron job is gone (both would run the backup twice)', () => {
		expect(cfg.crons).toBeUndefined();
	});
});

describe('GitHub checks', () => {
	const wf = readFileSync('.github/workflows/checks.yml', 'utf8');
	it('run the type check, build and tests on every dev and main push', () => {
		expect(wf).toMatch(/branches: \['main', 'dev\/\*\*'\]/);
		for (const step of ['npm run check', 'npm run build', 'npx vitest run']) expect(wf).toContain(step);
	});
	it('use only TEST secrets, one run at a time, read-only', () => {
		const secrets = [...wf.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]);
		expect(secrets.length).toBeGreaterThan(0);
		for (const s of secrets) expect(s).toMatch(/^TEST_/);
		expect(wf).toMatch(/concurrency:\s*\n\s*group: test-database/);
		expect(wf).toMatch(/permissions:\s*\n\s*contents: read/);
		expect(wf).not.toMatch(/aecdagwibuzczratkotf/);
	});
	it('the tests refuse the real project, and on GitHub insist on the test one', () => {
		const keep = { ...process.env };
		try {
			process.env.TEST_SUPABASE_URL = 'https://aecdagwibuzczratkotf.supabase.co';
			expect(() => testEnv()).toThrow(/REAL/);
			process.env.TEST_SUPABASE_URL = 'https://someoneelse.supabase.co';
			process.env.CI = 'true';
			expect(() => testEnv()).toThrow(/not the TEST project/);
		} finally {
			process.env = keep;
		}
	});
});

describe('Fonts and the security policy', () => {
	const cfg = readFileSync('vite.config.ts', 'utf8');
	it('fonts are never tucked into the CSS as data: (the policy only allows font files)', () => {
		expect(cfg).toMatch(/'font-src': \['self'\]/);
		expect(cfg).toMatch(/assetsInlineLimit: \(file\) => \(\/\\.\(woff2\?\|ttf\|otf\)\$\/\.test\(file\) \? false : undefined\)/);
		const rule = (file: string) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined);
		expect(rule('chakra-petch-vietnamese-400-normal.woff2')).toBe(false);
		expect(rule('icon.svg')).toBeUndefined();
	});
});
