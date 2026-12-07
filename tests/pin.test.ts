// Batch L-3 (Dave, 7 Dec 2026): log in with a 4-digit PIN; 3 wrong tries lock it until an
// email-link login; "paste your login link" for the installed iPhone app.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, anonClient, ensureTestUsers, signInAs, testEnv, TEST_USERS } from './test-supabase.ts';
import { logRows } from './ai-helpers.ts';
import { derivePepper, LOCKED_MESSAGE, loginWithTokens, sendLoginLink, loginWithLink, pinLocked, pinLogin, pinOff, pinPassword, readPastedLink, setPin } from '../src/lib/server/login.ts';

const SUPA = 'https://abcdefghijklmnop.supabase.co';
const APP = 'https://around-the-sun-tau.vercel.app';

describe('PIN rules (no database)', () => {
	it('turns a PIN into a long password that depends on the secret, the email and the PIN', () => {
		const p = pinPassword('x'.repeat(40), 'Dave@Example.com ', '1234');
		expect(p).toMatch(/^Aa1!/);
		expect(p.length).toBeGreaterThan(40);
		expect(p).not.toContain('1234');
		expect(pinPassword('x'.repeat(40), 'dave@example.com', '1234')).toBe(p); // email case and spaces don't matter
		expect(pinPassword('y'.repeat(40), 'dave@example.com', '1234')).not.toBe(p);
		expect(pinPassword('x'.repeat(40), 'eve@example.com', '1234')).not.toBe(p);
		expect(pinPassword('x'.repeat(40), 'dave@example.com', '1235')).not.toBe(p);
	});

	it('with no PIN secret set, one is made one-way from the backup key (never the key itself)', () => {
		const key = 'k'.repeat(44);
		expect(derivePepper(key)).toBe(derivePepper(key));
		expect(derivePepper(key)).not.toContain(key);
		expect(derivePepper(key).length).toBeGreaterThanOrEqual(32);
		expect(derivePepper('j'.repeat(44))).not.toBe(derivePepper(key));
	});

	it('reads only login links for this app’s own Supabase project or this app', () => {
		expect(readPastedLink(`${SUPA}/auth/v1/verify?token=abc123def456&type=magiclink&redirect_to=${APP}/auth/callback`, SUPA, APP)).toEqual({ kind: 'hash', tokenHash: 'abc123def456', type: 'magiclink' });
		// The link the app asked for: swapped for a code only this app can use.
		expect(readPastedLink(`Log in: ${SUPA}/auth/v1/verify?token=pkce_abc123def456&amp;type=magiclink&amp;redirect_to=https://evil.example/x  thanks`, SUPA, APP)).toEqual({
			kind: 'verify',
			url: `${SUPA}/auth/v1/verify?token=pkce_abc123def456&type=magiclink`
		});
		expect(readPastedLink(`${APP}/auth/callback?code=abcdefgh12345`, SUPA, APP)).toEqual({ kind: 'code', code: 'abcdefgh12345' });
		expect(readPastedLink(`${APP}/auth/callback?token_hash=abcdefgh12345&type=email`, SUPA, APP)).toEqual({ kind: 'hash', tokenHash: 'abcdefgh12345', type: 'email' });
		// Wrapped by an email app's link-checker: the login link inside is found.
		const inner = `${SUPA}/auth/v1/verify?token=pkce_abc123def456&type=magiclink&redirect_to=${APP}/auth/callback`;
		expect(readPastedLink(`https://www.google.com/url?q=${encodeURIComponent(inner)}&sa=D&source=gmail&ust=1&usg=AOv`, SUPA, APP)).toEqual({
			kind: 'verify',
			url: `${SUPA}/auth/v1/verify?token=pkce_abc123def456&type=magiclink`
		});
		expect(readPastedLink(`https://www.google.com/url?q=${encodeURIComponent('https://evil.example/auth/v1/verify?token=abc123def456&type=magiclink')}`, SUPA, APP)).toBeNull();
		// Refused: another site, another path, a bad type, a broken token, no link at all.
		expect(readPastedLink('https://evil.example/auth/v1/verify?token=abc123def456&type=magiclink', SUPA, APP)).toBeNull();
		expect(readPastedLink(`${SUPA}/rest/v1/tasks?token=abc123def456&type=magiclink`, SUPA, APP)).toBeNull();
		expect(readPastedLink(`${SUPA}/auth/v1/verify?token=abc123def456&type=admin`, SUPA, APP)).toBeNull();
		expect(readPastedLink(`${SUPA}/auth/v1/verify?token=abc%27%3Bdrop&type=magiclink`, SUPA, APP)).toBeNull();
		expect(readPastedLink('hello', SUPA, APP)).toBeNull();
		expect(readPastedLink(null, SUPA, APP)).toBeNull();
	});

	it('the emailed link is not tied to the device that asked (so it can be pasted into the iPhone app), and never makes accounts', async () => {
		const sent: { url: string; body: Record<string, unknown> }[] = [];
		const fakeFetch = (async (url: string, init?: RequestInit) => {
			sent.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) });
			return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
		}) as unknown as typeof fetch;
		const { error } = await sendLoginLink(SUPA, 'sb_publishable_test', 'dave@example.com', `${APP}/auth/callback`, fakeFetch);
		expect(error).toBeNull();
		expect(sent).toHaveLength(1);
		expect(sent[0].url).toContain(`${SUPA}/auth/v1/otp`);
		expect(sent[0].url).toContain(encodeURIComponent(`${APP}/auth/callback`));
		expect(sent[0].body).toMatchObject({ email: 'dave@example.com', create_user: false });
		expect(sent[0].body.code_challenge ?? null).toBeNull(); // no PKCE: not tied to one device
	});

	it('a pasted app link swaps the code from where Supabase sends it', async () => {
		const asked: string[] = [];
		const fakeFetch = (async (url: string) => {
			asked.push(url);
			return new Response(null, { status: 303, headers: { location: `${APP}/auth/callback?code=thecode123` } });
		}) as unknown as typeof fetch;
		const swapped: string[] = [];
		const db = { auth: { exchangeCodeForSession: async (c: string) => (swapped.push(c), { error: null }) }, rpc: async () => ({}) } as unknown as SupabaseClient;
		expect(await loginWithLink(db, { kind: 'verify', url: `${SUPA}/auth/v1/verify?token=pkce_x&type=magiclink` }, fakeFetch)).toBe(true);
		expect(asked).toEqual([`${SUPA}/auth/v1/verify?token=pkce_x&type=magiclink`]);
		expect(swapped).toEqual(['thecode123']);
		// An expired link: Supabase sends back an error, not a code.
		const expired = (async () => new Response(null, { status: 303, headers: { location: `${APP}/auth/callback?error=access_denied` } })) as unknown as typeof fetch;
		expect(await loginWithLink(db, { kind: 'verify', url: `${SUPA}/auth/v1/verify?token=pkce_x&type=magiclink` }, expired)).toBe(false);
	});
});

describe('PIN login (Test Alice and Test Bob)', () => {
	const pepper = testEnv().pinPepper;
	const admin = adminClient();
	const alice = TEST_USERS.alice.email;
	let ids: Record<'alice' | 'bob', string>;

	const clearLocks = async () => {
		const { error } = await admin.from('pin_locks').delete().neq('email_hash', '');
		if (error) throw error;
	};
	const tryPin = (email: string, pin: string) => pinLogin(anonClient(), pepper, email, pin);
	const linkLogin = async (email: string) => {
		const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
		if (link.error) throw link.error;
		const parts = readPastedLink(link.data.properties.action_link, testEnv().url, APP);
		expect(parts?.kind).toBe('hash');
		const db = anonClient();
		expect(await loginWithLink(db, parts!)).toBe(true);
		return db;
	};

	beforeAll(async () => {
		expect(pepper.length, 'TEST_PIN_PEPPER missing from .env.test').toBeGreaterThanOrEqual(32);
		ids = await ensureTestUsers();
		await clearLocks();
		expect(await setPin(await signInAs('alice'), pepper, '2468', '2468')).toMatchObject({ ok: true });
		expect(await setPin(await signInAs('bob'), pepper, '1357', '1357')).toMatchObject({ ok: true });
	});
	beforeEach(clearLocks);
	afterAll(async () => {
		await clearLocks();
		await pinOff(await signInAs('alice'));
		await pinOff(await signInAs('bob'));
	});

	it('setting a PIN checks it’s 4 digits typed twice, and is logged', async () => {
		const db = await signInAs('alice');
		expect(await setPin(db, pepper, '12a4', '12a4')).toMatchObject({ ok: false });
		expect(await setPin(db, pepper, '123', '123')).toMatchObject({ ok: false });
		expect(await setPin(db, pepper, '1234', '4321')).toMatchObject({ ok: false });
		expect(await setPin(db, undefined, '1234', '1234')).toMatchObject({ ok: false });
		expect(await setPin(db, pepper, '2468', '2468')).toMatchObject({ ok: true });
		expect((await logRows(db)).find((l) => l.action === 'pin_set')).toMatchObject({ agent: 'app', result: 'done' });
		expect((await db.from('profiles').select('pin_set_at').single()).data?.pin_set_at).toBeTruthy();
	});

	it('the right PIN logs in as you', async () => {
		const db = anonClient();
		expect(await pinLogin(db, pepper, alice, '2468')).toEqual({ ok: true });
		expect((await db.auth.getUser()).data.user?.id).toBe(ids.alice);
	});

	it('3 wrong tries lock it; then even the right PIN is refused, until an email-link login', async () => {
		expect(await tryPin(alice, '0000')).toMatchObject({ ok: false, locked: false, message: expect.stringContaining('2 tries left') });
		expect(await tryPin(alice, '0001')).toMatchObject({ ok: false, locked: false, message: expect.stringContaining('1 try left') });
		expect(await tryPin(alice, '0002')).toEqual({ ok: false, locked: true, message: LOCKED_MESSAGE });
		expect(await tryPin(alice, '2468')).toEqual({ ok: false, locked: true, message: LOCKED_MESSAGE });
		expect(await pinLocked(anonClient(), alice)).toBe(true);
		await linkLogin(alice); // the pasted-link path
		expect(await pinLocked(anonClient(), alice)).toBe(false);
		expect(await tryPin(alice, '2468')).toEqual({ ok: true });
	});

	it('a good PIN login starts the count again', async () => {
		await tryPin(alice, '0000');
		await tryPin(alice, '0000');
		expect(await tryPin(alice, '2468')).toEqual({ ok: true });
		expect(await tryPin(alice, '0000')).toMatchObject({ message: expect.stringContaining('2 tries left') });
	});

	it('many tries at once can’t slip past the limit', async () => {
		const all = await Promise.all(['1', '2', '3', '4', '5', '6'].map((d) => tryPin(alice, `000${d}`)));
		expect(all.filter((r) => !r.ok && !r.locked)).toHaveLength(2);
		expect(await tryPin(alice, '2468')).toMatchObject({ ok: false, locked: true });
	});

	it('Bob’s PIN never opens Alice’s account', async () => {
		expect(await tryPin(alice, '1357')).toMatchObject({ ok: false });
		const db = anonClient();
		expect(await pinLogin(db, pepper, TEST_USERS.bob.email, '1357')).toEqual({ ok: true });
		expect((await db.auth.getUser()).data.user?.id).toBe(ids.bob);
	});

	it('an unknown email gets the same answer as a wrong PIN', async () => {
		expect(await tryPin('nobody-here@example.com', '2468')).toMatchObject({ ok: false, locked: false, message: expect.stringContaining('2 tries left') });
	});

	it('PINs can’t be tried against Supabase directly: the bare PIN, or the wrong secret, don’t work', async () => {
		for (const password of ['2468', '246824', pinPassword('z'.repeat(40), alice, '2468')]) {
			const { error } = await anonClient().auth.signInWithPassword({ email: alice, password });
			expect(error).not.toBeNull();
		}
	});

	it('nobody can read or change the try counts except through the three checks', async () => {
		await tryPin(alice, '0000');
		await tryPin(alice, '0000');
		await tryPin(alice, '0000');
		const bob = await signInAs('bob');
		for (const db of [bob, anonClient()]) {
			const read = await db.from('pin_locks').select('*');
			expect(read.data ?? []).toEqual([]);
			expect((await db.from('pin_locks').delete().neq('email_hash', '').select('*')).data ?? []).toEqual([]);
		}
		// Bob clearing clears only his own count; logged out, it isn't allowed at all.
		await bob.rpc('pin_clear');
		expect((await anonClient().rpc('pin_clear')).error).not.toBeNull();
		expect(await pinLocked(anonClient(), alice)).toBe(true);
	});

	it('a link opened in a browser logs that browser in (and unlocks the PIN); junk is refused', async () => {
		for (let i = 0; i < 4; i++) await tryPin(alice, '0000');
		const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: alice });
		if (link.error) throw link.error;
		// What the browser gets after opening the link: a login, after the "#".
		const src = anonClient();
		const { data: v } = await src.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: 'magiclink' });
		const at = v.session!.access_token;
		const rt = v.session!.refresh_token;
		expect(await loginWithTokens(anonClient(), 'not-a-token', rt)).toBe(false);
		expect(await loginWithTokens(anonClient(), `${at}x`, 'bad token!')).toBe(false);
		const db = anonClient();
		expect(await loginWithTokens(db, at, rt)).toBe(true);
		expect((await db.auth.getUser()).data.user?.id).toBe(ids.alice);
		expect(await pinLocked(anonClient(), alice)).toBe(false);
	});

	it('turning the PIN off means the PIN no longer works (email links still do)', async () => {
		const db = await signInAs('alice');
		expect(await pinOff(db)).toMatchObject({ ok: true });
		expect((await db.from('profiles').select('pin_set_at').single()).data?.pin_set_at).toBeNull();
		expect(await tryPin(alice, '2468')).toMatchObject({ ok: false });
		await linkLogin(alice);
		expect(await setPin(await signInAs('alice'), pepper, '2468', '2468')).toMatchObject({ ok: true });
	});
});
