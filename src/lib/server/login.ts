// Logging in (batch L-3, Dave 7 Dec 2026): a 4-digit PIN, and "paste your login link".
//
// PIN: your 4 digits are never stored or sent anywhere as they are. The server mixes them with
// a secret only it knows (PIN_PEPPER) and your email into a long password, and logs in with
// Supabase's normal password login. Without the pepper, nobody can try PINs against Supabase
// directly, so every try goes through here, where the database counts it BEFORE checking
// (pin_try, 0029): 3 tries, then locked until a good login by link clears it (pin_clear).
//
// Paste: the iPhone opens emailed links in the default browser, not in the installed app. So
// you can copy the link from the email and paste it into the app instead. Only links for this
// app's own Supabase project, or this app's own /auth/callback, are accepted.
import { createHmac, randomBytes } from 'node:crypto';
import { createClient, type EmailOtpType, type SupabaseClient } from '@supabase/supabase-js';
import { no, ok, type Result } from './result.ts';
import { writeLog } from './safety/shared.ts';

export const PIN_TRIES = 3;
const PIN_RE = /^\d{4}$/;
const EMAIL_MAX = 320;

/** The link types an emailed login link can carry (shared with /auth/callback). */
export const LINK_TYPES: EmailOtpType[] = ['magiclink', 'email', 'signup', 'invite', 'recovery', 'email_change'];

export const LOCKED_MESSAGE = 'Your PIN is locked after 3 wrong tries. Log in with an email link to unlock it.';

export const cleanEmail = (v: unknown) => String(v ?? '').trim().toLowerCase();

/**
 * The PIN secret (Dave, 7 Dec 2026: "get rid of the need for the code"; a separate secret is
 * ADD-LATER). PIN_PEPPER if one is set; otherwise made one-way from the backup key the live
 * app already has (HMAC, labelled "PIN", so the backup key itself is never used or shown).
 * Neither set (test versions) = no PIN login, email links only.
 */
export function derivePepper(backupKey: string): string {
	return createHmac('sha256', backupKey).update('around-the-sun login PIN v1').digest('base64url');
}

export async function serverPepper(): Promise<string | undefined> {
	const { PIN_PEPPER } = await import('$app/env/private');
	if (PIN_PEPPER) return PIN_PEPPER;
	const backupKey = process.env.BACKUP_ENCRYPTION_KEY;
	return backupKey && backupKey.length >= 32 ? derivePepper(backupKey) : undefined;
}

/** The long password a PIN stands for. "Aa1!" meets any Supabase password rule. */
export function pinPassword(pepper: string, email: string, pin: string): string {
	return `Aa1!${createHmac('sha256', pepper).update(`${cleanEmail(email)}\n${pin}`).digest('base64url')}`;
}

/** After any good login: clear your own PIN try count (a link login unlocks the PIN). */
// If it can't (a network blip), the login still counts; the count clears at the next good login.
async function afterLogin(db: SupabaseClient) {
	await Promise.resolve()
		.then(() => db.rpc('pin_clear'))
		.catch(() => {});
}

export type PinLogin = { ok: true } | { ok: false; locked: boolean; message: string };

/**
 * Log in with email + PIN. The reply is the same whether or not the email has an account,
 * so this can't be used to find out who has one.
 */
export async function pinLogin(db: SupabaseClient, pepper: string, emailIn: unknown, pinIn: unknown): Promise<PinLogin> {
	const email = cleanEmail(emailIn);
	const pin = String(pinIn ?? '').trim();
	if (!email.includes('@') || email.length > EMAIL_MAX) return { ok: false, locked: false, message: 'Please enter your email address.' };
	if (!PIN_RE.test(pin)) return { ok: false, locked: false, message: 'Your PIN is 4 digits.' };

	// Count this try first, so many tries at once can't slip past the limit.
	const { data: left, error } = await db.rpc('pin_try', { p_email: email });
	if (error || typeof left !== 'number') return { ok: false, locked: false, message: 'Couldn’t check your PIN just now. Use an email link instead.' };
	if (left < 0) return { ok: false, locked: true, message: LOCKED_MESSAGE };

	const { error: wrong } = await db.auth.signInWithPassword({ email, password: pinPassword(pepper, email, pin) });
	if (wrong) {
		if (left === 0) return { ok: false, locked: true, message: LOCKED_MESSAGE };
		return { ok: false, locked: false, message: `That PIN didn’t work. ${left} ${left === 1 ? 'try' : 'tries'} left, then it locks until you log in with an email link.` };
	}
	await afterLogin(db);
	await writeLog(db, { agent: 'app', action: 'login_pin', result: 'done', detail: 'Logged in with your PIN.' }).catch(() => {});
	return { ok: true };
}

/**
 * Emails a login link that isn't tied to the browser or app that asked for it (Dave,
 * 7 Dec 2026). The normal (PKCE) link only works where it was requested, and on an iPhone
 * the email opens Chrome, not the home-screen app. This link can be pasted into the app (or
 * any copy of it) and works once, within an hour, like any emailed login link. Never creates
 * accounts.
 */
export async function sendLoginLink(supabaseUrl: string, publicKey: string, email: string, redirectTo: string, fetcher?: typeof fetch) {
	const sender = createClient(supabaseUrl, publicKey, {
		auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
		...(fetcher ? { global: { fetch: fetcher } } : {})
	});
	return sender.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } });
}

/**
 * The emailed link (sendLoginLink) hands the login to whatever browser opens it, in the part
 * of the address after "#", which only that browser's page can read. The login page sends it
 * here, Supabase checks it, and that browser is logged in (Dave, 7 Dec 2026: on an iPhone,
 * even press-and-hold opens the link in Chrome, so the link can't be copied unused).
 */
export async function loginWithTokens(db: SupabaseClient, accessIn: unknown, refreshIn: unknown): Promise<boolean> {
	const access_token = String(accessIn ?? '');
	const refresh_token = String(refreshIn ?? '');
	if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(access_token) || access_token.length > 4000) return false;
	if (!/^[\w-]{6,200}$/.test(refresh_token)) return false;
	const { data, error } = await db.auth.setSession({ access_token, refresh_token });
	if (error || !data.user) return false;
	await afterLogin(db);
	await writeLog(db, { agent: 'app', action: 'login_link', result: 'done', detail: 'Logged in with an email link.' }).catch(() => {});
	return true;
}

/** Is this email's PIN locked? (For the login screen.) */
export async function pinLocked(db: SupabaseClient, email: unknown): Promise<boolean> {
	const { data, error } = await db.rpc('pin_locked', { p_email: cleanEmail(email) });
	return error ? false : data === true;
}

/** Set or change your PIN (you're logged in; typed twice). */
export async function setPin(db: SupabaseClient, pepper: string | undefined, pinIn: unknown, againIn: unknown): Promise<Result> {
	if (!pepper) return no('PIN login isn’t set up on this server yet.');
	const pin = String(pinIn ?? '').trim();
	if (!PIN_RE.test(pin)) return no('A PIN is 4 digits.');
	if (pin !== String(againIn ?? '').trim()) return no('The two PINs don’t match. Type the same 4 digits twice.');
	const { data } = await db.auth.getUser();
	const email = data.user?.email;
	if (!email) return no('Log in first.');
	const { error } = await db.auth.updateUser({ password: pinPassword(pepper, email, pin) });
	if (error && error.code !== 'same_password') {
		if (error.code === 'reauthentication_needed') return no('For safety, log in with an email link first, then set your PIN straight away.');
		return no('Couldn’t set your PIN just now. Try again in a moment.');
	}
	await db.from('profiles').update({ pin_set_at: new Date().toISOString() }).not('id', 'is', null);
	await afterLogin(db);
	await writeLog(db, { agent: 'app', action: 'pin_set', result: 'done', detail: 'You set a login PIN.' });
	return ok('PIN set. Next time, log in with your email and PIN.');
}

/** Turn the PIN off: the password becomes a random one nobody knows. Email links still work. */
export async function pinOff(db: SupabaseClient): Promise<Result> {
	const { error } = await db.auth.updateUser({ password: `Aa1!${randomBytes(32).toString('base64url')}` });
	if (error) return no('Couldn’t turn the PIN off just now. Try again in a moment.');
	await db.from('profiles').update({ pin_set_at: null }).not('id', 'is', null);
	await writeLog(db, { agent: 'app', action: 'pin_off', result: 'done', detail: 'You turned the login PIN off.' });
	return ok('PIN off. Log in with an email link from now on.');
}

export type PastedLink =
	| { kind: 'hash'; tokenHash: string; type: EmailOtpType }
	| { kind: 'code'; code: string }
	| { kind: 'verify'; url: string };

/**
 * Reads a pasted login link. Accepts only this app's Supabase project's own verify link, or
 * this app's own /auth/callback link. Anything else (another site, a broken link) is null.
 */
export function readPastedLink(text: unknown, supabaseUrl: string, appOrigin: string): PastedLink | null {
	// Every link in the text, and links wrapped inside others (an email app's
	// "google.com/url?q=https%3A%2F%2F…" link-checker), tried in turn.
	const raw = String(text ?? '').slice(0, 4000).replace(/&amp;/g, '&');
	let unwrapped = '';
	try {
		unwrapped = decodeURIComponent(raw);
	} catch {
		/* not encoded */
	}
	// A link starting at every "https://", so one inside another is found too.
	const starts = (s: string) => [...s.matchAll(/(?=https:\/\/|http:\/\/localhost)/g)].map((m) => s.slice(m.index).match(/^[^\s<>"']+/)?.[0] ?? '');
	const tried = new Set<string>();
	for (const candidate of [...starts(raw), ...starts(unwrapped)]) {
		// A wrapped link's own end: stop at the wrapper's next parameter.
		for (const link of [candidate, candidate.split(/&(?:sa|source|ust|usg|data)=/)[0]]) {
			if (tried.has(link)) continue;
			tried.add(link);
			const read = readOneLink(link, supabaseUrl, appOrigin);
			if (read) return read;
		}
	}
	return null;
}

function readOneLink(link: string, supabaseUrl: string, appOrigin: string): PastedLink | null {
	let u: URL;
	try {
		u = new URL(link);
	} catch {
		return null;
	}
	const type = u.searchParams.get('type') as EmailOtpType | null;
	const validType = !!type && LINK_TYPES.includes(type);

	if (u.origin === new URL(supabaseUrl).origin && u.pathname === '/auth/v1/verify') {
		const token = u.searchParams.get('token') ?? '';
		if (!/^[A-Za-z0-9_-]{8,200}$/.test(token) || !validType) return null;
		// A link the app asked for carries a one-time "pkce_" token: Supabase swaps it for a code
		// that only the app that asked can use. Rebuilt here from just the parts we need.
		if (token.startsWith('pkce_')) return { kind: 'verify', url: `${u.origin}/auth/v1/verify?token=${encodeURIComponent(token)}&type=${type}` };
		return { kind: 'hash', tokenHash: token, type: type! };
	}
	if (u.origin === appOrigin && u.pathname === '/auth/callback') {
		const code = u.searchParams.get('code');
		if (code && /^[A-Za-z0-9_-]{8,200}$/.test(code)) return { kind: 'code', code };
		const tokenHash = u.searchParams.get('token_hash') ?? '';
		if (/^[A-Za-z0-9_-]{8,200}$/.test(tokenHash) && validType) return { kind: 'hash', tokenHash, type: type! };
	}
	return null;
}

/** Turns a login link (tapped or pasted) into a login on this device. */
export async function loginWithLink(db: SupabaseClient, link: PastedLink, fetcher: typeof fetch = fetch): Promise<boolean> {
	let code: string | null = null;
	if (link.kind === 'hash') {
		const { error } = await db.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
		if (error) return false;
	} else {
		if (link.kind === 'code') code = link.code;
		else {
			// Ask Supabase where the link leads (without following it) and take the code from there.
			const r = await fetcher(link.url, { redirect: 'manual' }).catch(() => null);
			const to = r?.headers.get('location');
			if (!to) return false;
			try {
				code = new URL(to).searchParams.get('code');
			} catch {
				return false;
			}
		}
		if (!code) return false;
		const { error } = await db.auth.exchangeCodeForSession(code);
		if (error) return false;
	}
	await afterLogin(db);
	return true;
}
