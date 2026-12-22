// The few Google calls the app makes (batch C part 2), and nothing else. Every call goes
// through one "sender", so tests swap in a pretend Google (no real calls, no cost).
// Least privilege: three Calendar scopes, never full calendar access.
import { tokenKey } from './crypto.ts';

export const SCOPES = [
	'https://www.googleapis.com/auth/calendar.calendarlist.readonly', // list the calendars you can tick
	'https://www.googleapis.com/auth/calendar.events.readonly', // read events
	'https://www.googleapis.com/auth/calendar.app.created' // make and write ONLY the app's own calendar
];

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
/** The only outside address the app may send your browser to for Google's sign-in (batch S-2). */
export const GOOGLE_SIGN_IN_ORIGIN = new URL(AUTH).origin;
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/calendar/v3';

export interface GoogleRequest {
	method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
	url: string;
	/** Form fields (token endpoints). */
	form?: Record<string, string>;
	/** JSON body (calendar calls). */
	json?: unknown;
	/** Access key for calendar calls. */
	token?: string;
}
export interface GoogleResponse {
	status: number;
	json: Record<string, unknown> | null;
}
export type GoogleSender = (req: GoogleRequest) => Promise<GoogleResponse>;

export interface GoogleConfig {
	clientId: string;
	clientSecret: string;
	key: Buffer;
	send: GoogleSender;
}

const fetchSender: GoogleSender = async (req) => {
	const headers: Record<string, string> = {};
	let body: string | undefined;
	if (req.form) {
		headers['content-type'] = 'application/x-www-form-urlencoded';
		body = new URLSearchParams(req.form).toString();
	} else if (req.json !== undefined) {
		headers['content-type'] = 'application/json';
		body = JSON.stringify(req.json);
	}
	if (req.token) headers.authorization = `Bearer ${req.token}`;
	const res = await fetch(req.url, { method: req.method, headers, body, signal: AbortSignal.timeout(15_000) });
	const text = await res.text();
	let json: Record<string, unknown> | null = null;
	try {
		json = text ? JSON.parse(text) : null;
	} catch {
		json = null;
	}
	return { status: res.status, json };
};

let testConfig: GoogleConfig | null = null;
/** Tests only: use a pretend Google and a test key. */
export function setGoogleForTests(c: GoogleConfig | null) {
	testConfig = c;
}

/** The Google settings, or null when Google isn't set up (the Settings card says so). */
export async function googleConfig(): Promise<GoogleConfig | null> {
	if (testConfig) return testConfig;
	const env = await import('$app/env/private');
	if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) return null;
	return { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, key: tokenKey(env.TOKEN_ENCRYPTION_KEY), send: fetchSender };
}

/** Shown when Google no longer accepts the stored sign-in (batch S-1). */
export const SIGN_IN_AGAIN = 'Google needs you to sign in again.';
/** Shown when the Calendar API is switched off in the Google project (batch S-1). */
export const API_OFF = 'The Google Calendar API isn’t switched on in your Google project yet.';

/** The permissions you didn't tick on Google's screen: the sync needs all three. */
export function missingScopes(granted: string): string[] {
	const have = new Set(granted.split(/\s+/));
	return SCOPES.filter((s) => !have.has(s));
}

function fail(what: string, r: GoogleResponse): never {
	const msg = (r.json?.error as { message?: string } | undefined)?.message ?? (r.json?.error_description as string | undefined) ?? `HTTP ${r.status}`;
	if (r.status === 403 && /has not been used in project|it is disabled/i.test(String(msg))) throw new Error(API_OFF);
	throw new Error(`Google: ${what} failed (${String(msg).slice(0, 120)}).`);
}

// ---- sign-in (OAuth) -------------------------------------------------------------

export function authUrl(c: GoogleConfig, redirectUri: string, state: string): string {
	const q = new URLSearchParams({
		client_id: c.clientId,
		redirect_uri: redirectUri,
		response_type: 'code',
		scope: SCOPES.join(' '),
		access_type: 'offline',
		prompt: 'consent',
		include_granted_scopes: 'false',
		state
	});
	return `${AUTH}?${q}`;
}

export async function exchangeCode(c: GoogleConfig, code: string, redirectUri: string): Promise<{ refresh: string; access: string; scope: string }> {
	const r = await c.send({
		method: 'POST',
		url: TOKEN,
		form: { code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }
	});
	if (r.status !== 200 || !r.json?.refresh_token || !r.json.access_token) fail('sign-in', r);
	return { refresh: String(r.json!.refresh_token), access: String(r.json!.access_token), scope: String(r.json!.scope ?? '') };
}

export async function accessToken(c: GoogleConfig, refresh: string): Promise<string> {
	const r = await c.send({
		method: 'POST',
		url: TOKEN,
		form: { refresh_token: refresh, client_id: c.clientId, client_secret: c.clientSecret, grant_type: 'refresh_token' }
	});
	if (r.json?.error === 'invalid_grant') throw new Error(SIGN_IN_AGAIN); // expired, or access removed at Google
	if (r.status !== 200 || !r.json?.access_token) fail('refreshing access', r);
	return String(r.json!.access_token);
}

/** Cancels the app's access at Google. */
export async function revoke(c: GoogleConfig, token: string): Promise<void> {
	const r = await c.send({ method: 'POST', url: REVOKE, form: { token } });
	if (r.status !== 200 && r.status !== 400) fail('cancelling access', r); // 400 = already cancelled
}

// ---- calendar ----------------------------------------------------------------------

export interface GCalendar {
	id: string;
	name: string;
	primary: boolean;
}

export async function listCalendars(c: GoogleConfig, token: string): Promise<GCalendar[]> {
	const r = await c.send({ method: 'GET', url: `${API}/users/me/calendarList?maxResults=100`, token });
	if (r.status !== 200) fail('listing calendars', r);
	return ((r.json?.items as Record<string, unknown>[]) ?? []).map((x) => ({
		id: String(x.id),
		name: String(x.summaryOverride ?? x.summary ?? x.id).slice(0, 120),
		primary: x.primary === true
	}));
}

export async function createCalendar(c: GoogleConfig, token: string, name: string, timeZone: string): Promise<string> {
	const r = await c.send({ method: 'POST', url: `${API}/calendars`, token, json: { summary: name, timeZone } });
	if (r.status !== 200 || !r.json?.id) fail('making the Around the Sun calendar', r);
	return String(r.json!.id);
}

export interface GEvent {
	id: string;
	summary?: string;
	status?: string;
	start?: { date?: string; dateTime?: string };
	end?: { date?: string; dateTime?: string };
}

/** Google sends events in pages of up to 250: read them all (batch S-1), within reason. */
const MAX_PAGES = 40;

export async function listEvents(c: GoogleConfig, token: string, calendarId: string, timeMin: string, timeMax: string, timeZone: string): Promise<GEvent[]> {
	const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', timeMin, timeMax, timeZone, maxResults: '250' });
	const out: GEvent[] = [];
	for (let page = 0; page < MAX_PAGES; page++) {
		const r = await c.send({ method: 'GET', url: `${API}/calendars/${encodeURIComponent(calendarId)}/events?${q}`, token });
		if (r.status !== 200) fail('reading events', r);
		out.push(...((r.json?.items as GEvent[]) ?? []));
		const next = r.json?.nextPageToken;
		if (!next) return out;
		q.set('pageToken', String(next));
	}
	throw new Error('Google: reading events failed (one calendar has too many events).'); // never a part-read list
}

export async function insertEvent(c: GoogleConfig, token: string, calendarId: string, body: unknown): Promise<string> {
	const r = await c.send({ method: 'POST', url: `${API}/calendars/${encodeURIComponent(calendarId)}/events`, token, json: body });
	if (r.status !== 200 || !r.json?.id) fail('adding an event', r);
	return String(r.json!.id);
}

export async function patchEvent(c: GoogleConfig, token: string, calendarId: string, eventId: string, body: unknown): Promise<boolean> {
	const r = await c.send({ method: 'PATCH', url: `${API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, token, json: body });
	if (r.status === 404 || r.status === 410) return false; // gone in Google: add it again
	if (r.status !== 200) fail('changing an event', r);
	return true;
}

export async function deleteEvent(c: GoogleConfig, token: string, calendarId: string, eventId: string): Promise<void> {
	const r = await c.send({ method: 'DELETE', url: `${API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, token });
	if (r.status !== 204 && r.status !== 200 && r.status !== 404 && r.status !== 410) fail('deleting an event', r);
}
