// Batch S-2: pressing "Connect Google Calendar" must reach Google's sign-in.
// The first real connect (22 Dec 2026) showed "500 Internal Error": SvelteKit refuses to send a
// browser to an outside address unless the code names it, and the start route didn't.
// No database needed: these check the redirect itself and the route's source.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isRedirect, redirect } from '@sveltejs/kit';
import { authUrl, GOOGLE_SIGN_IN_ORIGIN, type GoogleConfig } from '../src/lib/server/google/client.ts';

const config: GoogleConfig = { clientId: 'made-up-client', clientSecret: 'made-up-value', key: Buffer.alloc(32, 7), send: async () => ({ status: 200, json: {} }) };
const url = authUrl(config, 'https://app.example/settings/google/callback', 'a'.repeat(48));

function attempt(run: () => never): unknown {
	try {
		run();
	} catch (e) {
		return e;
	}
}

describe('Connect reaches Google', () => {
	it("the sign-in address is Google's own", () => {
		expect(GOOGLE_SIGN_IN_ORIGIN).toBe('https://accounts.google.com');
		expect(new URL(url).origin).toBe(GOOGLE_SIGN_IN_ORIGIN);
	});

	it('with Google named, the browser is sent to the sign-in', () => {
		const e = attempt(() => redirect(303, url, { external: [GOOGLE_SIGN_IN_ORIGIN] }));
		expect(isRedirect(e)).toBe(true);
		expect((e as { status: number; location: string }).status).toBe(303);
		expect((e as { status: number; location: string }).location).toBe(url);
	});

	it('without it, SvelteKit refuses (this was the 500)', () => {
		const e = attempt(() => redirect(303, url));
		expect(isRedirect(e)).toBe(false);
		expect(String(e)).toMatch(/external/i);
	});

	it('only Google is allowed: another outside address is still refused', () => {
		const e = attempt(() => redirect(303, 'https://evil.example/o/oauth2/v2/auth', { external: [GOOGLE_SIGN_IN_ORIGIN] }));
		expect(isRedirect(e)).toBe(false);
	});

	it('the start route names Google and nothing wider', () => {
		const src = readFileSync('src/routes/(app)/settings/google/start/+server.ts', 'utf8');
		expect(src).toContain('{ external: [GOOGLE_SIGN_IN_ORIGIN] }');
		expect(src).not.toContain('external: true');
	});
});

describe('Settings → Connected accounts', () => {
	it('no longer lists the old Basiq bank feed; Gmail and Xero stay', () => {
		const src = readFileSync('src/routes/(app)/settings/+page.server.ts', 'utf8');
		expect(src).not.toMatch(/name: '[^']*Basiq/);
		expect(src).toContain("{ name: 'Gmail', status: 'Not connected yet' }");
		expect(src).toContain("{ name: 'Xero', status: 'Not connected yet' }");
	});
});
