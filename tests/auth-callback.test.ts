// The login-link landing page must only ever end on '/' (logged in) or
// '/login?error=link'. Uses a pretend Supabase connection: no email is sent and
// neither project is touched.
import { describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { GET } from '../src/routes/auth/callback/+server.ts';

function fakeSupabase(linkIsValid: boolean) {
	const reply = async () => ({ error: linkIsValid ? null : { message: 'invalid' } });
	// Batch L-3: a good login also clears the PIN try count (pin_clear).
	return { auth: { exchangeCodeForSession: reply, verifyOtp: reply }, rpc: async () => ({ data: null, error: null }) };
}

async function landingPage(query: string, linkIsValid = true): Promise<string> {
	const url = new URL(`https://around-the-sun.example/auth/callback${query}`);
	try {
		await GET({ url, locals: { supabase: fakeSupabase(linkIsValid), user: null } } as never);
	} catch (e) {
		if (isRedirect(e)) return e.location;
		throw e;
	}
	throw new Error('Callback did not redirect');
}

describe('Login link landing page', () => {
	it('a good link logs you in and goes to the home page', async () => {
		expect(await landingPage('?code=good')).toBe('/');
	});

	it('the token_hash style of link also works', async () => {
		expect(await landingPage('?token_hash=good&type=magiclink')).toBe('/');
	});

	it('a bad or used code goes to the friendly error', async () => {
		expect(await landingPage('?code=bad', false)).toBe('/login?error=link');
	});

	it('an expired link reported by Supabase goes to the friendly error', async () => {
		expect(await landingPage('?error=access_denied&error_code=otp_expired')).toBe('/login?error=link');
	});

	it('no code at all goes to the friendly error', async () => {
		expect(await landingPage('')).toBe('/login?error=link');
	});

	it('an unknown link type is refused', async () => {
		expect(await landingPage('?token_hash=good&type=something_else')).toBe('/login?error=link');
	});

	it('never sends you to an address hidden in the link', async () => {
		for (const q of ['?code=good&next=https://example.org', '?next=https://example.org', '?code=good&redirect_to=//example.org']) {
			const where = await landingPage(q);
			expect(['/', '/login?error=link']).toContain(where);
		}
	});
});
