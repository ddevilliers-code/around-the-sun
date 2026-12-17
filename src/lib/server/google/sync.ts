// Google Calendar sync (batch C part 2). Only ever called through the safety gate as the
// "calendar" agent (see safety/registry.ts). Rules:
// - READ events only from the calendars you approved; keep a read-only copy
//   (from 31 days back to 26 weeks ahead).
// - WRITE only into the app's own "Around the Sun" calendar, never anywhere else.
// - Google event titles are untrusted data: cleaned, shown as text, never obeyed or sent to the AI.
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays } from '../../recurrence.ts';
import { DEFAULT_TIME_ZONE, todayIn } from '../../days.ts';
import { decryptToken, encryptToken } from './crypto.ts';
import * as g from './client.ts';
import { isPaused } from '../safety/shared.ts';

export const SYNC_WEEKS = 26;
/** How far back the copy goes, so the days just gone don't go blank (batch S-1). */
export const BACK_DAYS = 31;
export const APP_CALENDAR_NAME = 'Around the Sun';

export interface Connection {
	id: string;
	account_email: string | null;
	refresh_token_enc: string;
	calendars: { id: string; name: string; primary?: boolean }[];
	approved_calendars: string[];
	approved_at: string | null;
	app_calendar_id: string | null;
	/** When a sync last FINISHED. */
	last_sync_at: string | null;
	/** When one last started: empty once it finishes (batch S-1). */
	sync_started_at: string | null;
	last_error: string | null;
}
const CONN_COLUMNS = 'id, account_email, refresh_token_enc, calendars, approved_calendars, approved_at, app_calendar_id, last_sync_at, sync_started_at, last_error';

// ---- plain helpers (tested without a database) -------------------------------------

/** Untrusted text from Google: no control characters, one line, at most 200 characters. */
export function cleanTitle(s: unknown): string {
	const t = String(s ?? '')
		.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 200);
	return t || '(no title)';
}

export interface DayRow {
	calendar_id: string;
	google_id: string;
	title: string;
	day: string;
	starts: string | null;
	ends: string | null;
}

/**
 * One Google event → one row per day it touches, between `from` and `to`.
 * Times are read from the text Google sends in your own time zone (we ask for it).
 * All-day events: no times. An event across midnight is split into each day's part.
 */
export function eventToRows(ev: g.GEvent, calendarId: string, from: string, to: string): DayRow[] {
	if (ev.status === 'cancelled' || !ev.id) return [];
	const base = { calendar_id: calendarId, google_id: String(ev.id).slice(0, 300), title: cleanTitle(ev.summary) };
	const out: DayRow[] = [];
	const inRange = (d: string) => d >= from && d <= to;
	if (ev.start?.date) {
		const last = addDays(ev.end?.date ?? addDays(ev.start.date, 1), -1); // end date is exclusive
		for (let d = ev.start.date; d <= last && d <= to; d = addDays(d, 1)) if (inRange(d)) out.push({ ...base, day: d, starts: null, ends: null });
		return out;
	}
	const s = ev.start?.dateTime;
	const e = ev.end?.dateTime;
	if (!s || !e) return [];
	const sd = s.slice(0, 10);
	const st = s.slice(11, 16);
	const ed = e.slice(0, 10);
	const et = e.slice(11, 16);
	if (sd === ed) {
		if (et > st && inRange(sd)) out.push({ ...base, day: sd, starts: st, ends: et });
		return out;
	}
	for (let d = sd; d <= ed && d <= to; d = addDays(d, 1)) {
		const a = d === sd ? st : '00:00';
		const b = d === ed ? et : '23:59';
		if (b > a && inRange(d)) out.push({ ...base, day: d, starts: a, ends: b });
	}
	return out;
}

interface PushItem {
	kind: 'block' | 'event';
	id: string;
	title: string;
	day: string;
	starts: string | null;
	ends: string | null;
	minutes?: number | null;
}

/** What gets written to Google for one app item (timed, or all-day for a length-only block). */
export function googleBody(item: PushItem, timeZone: string): Record<string, unknown> {
	const tag = item.kind === 'block' ? 'work' : 'event';
	const description = `Added by Around the Sun (${tag}). Change it in the app; changes made here may be overwritten.`;
	if (item.starts && item.ends) {
		return {
			summary: item.title,
			description,
			start: { dateTime: `${item.day}T${item.starts.slice(0, 5)}:00`, timeZone },
			end: { dateTime: `${item.day}T${item.ends.slice(0, 5)}:00`, timeZone }
		};
	}
	const m = item.minutes ?? 0;
	const len = m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
	return { summary: `${item.title} · ${len}`, description, start: { date: item.day }, end: { date: addDays(item.day, 1) } };
}

export const hashOf = (body: unknown) => createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 32);

// ---- the connection ------------------------------------------------------------------

export async function getConnection(db: SupabaseClient): Promise<Connection | null> {
	const { data } = await db.from('connections').select(CONN_COLUMNS).eq('provider', 'google').maybeSingle();
	return (data as Connection | null) ?? null;
}

async function timeZoneOf(db: SupabaseClient): Promise<string> {
	const { data } = await db.from('profiles').select('time_zone').maybeSingle();
	return (data?.time_zone as string | undefined) ?? DEFAULT_TIME_ZONE;
}

/** After Google's sign-in: store the key (encrypted) and the calendars you can tick. Nothing syncs until you approve. */
export async function saveConnection(db: SupabaseClient, c: g.GoogleConfig, refresh: string, access: string): Promise<void> {
	const cals = await g.listCalendars(c, access);
	const email = cals.find((x) => x.primary)?.id ?? null;
	const refresh_token_enc = encryptToken(refresh, c.key);
	const existing = await getConnection(db);
	if (existing) {
		// A new sign-in starts again from "not approved".
		const { error } = await db
			.from('connections')
			.update({ refresh_token_enc, account_email: email, calendars: cals, approved_at: null, approved_calendars: [], sync_started_at: null, last_error: null })
			.eq('id', existing.id);
		if (error) throw new Error('Could not save the Google connection.');
		return;
	}
	const ins = await db.from('connections').insert({ provider: 'google', account_email: email, refresh_token_enc }).select('id').single();
	if (ins.error || !ins.data) throw new Error('Could not save the Google connection.');
	await db.from('connections').update({ calendars: cals }).eq('id', ins.data.id);
}

async function access(db: SupabaseClient, c: g.GoogleConfig): Promise<{ conn: Connection; token: string }> {
	const conn = await getConnection(db);
	if (!conn) throw new Error('Google is not connected.');
	let refresh: string;
	try {
		refresh = decryptToken(conn.refresh_token_enc, c.key);
	} catch {
		throw new Error(g.SIGN_IN_AGAIN); // the server's key has changed, so the stored sign-in can't be read
	}
	return { conn, token: await g.accessToken(c, refresh) };
}

/** Is it approved for exactly what it touches now? (Used by the gate before any write.) */
export function standingApproval(conn: Connection | null): string | null {
	if (!conn) return 'Google is not connected.';
	if (!conn.approved_at) return 'Not approved: approve what it reads and writes in Settings first.';
	if (!conn.app_calendar_id) return 'Not approved: the Around the Sun calendar is not set up.';
	return null;
}

// ---- the actions (called only by the calendar agent, through the gate) -----------------

/** Refreshes the list of calendars you can tick (read only). */
export async function refreshCalendars(db: SupabaseClient, c: g.GoogleConfig): Promise<string> {
	const { conn, token } = await access(db, c);
	const cals = (await g.listCalendars(c, token)).filter((x) => x.id !== conn.app_calendar_id);
	await db.from('connections').update({ calendars: cals }).eq('id', conn.id);
	return `Found ${cals.length} calendar${cals.length === 1 ? '' : 's'}.`;
}

/**
 * Your OK for the sync: read from these calendars, write only into "Around the Sun"
 * (made now if it doesn't exist). Runs only after you confirm the proposal.
 */
export async function approveSync(db: SupabaseClient, c: g.GoogleConfig, wanted: unknown): Promise<string> {
	const { conn, token } = await access(db, c);
	const known = new Set(conn.calendars.map((x) => x.id));
	const ids = [...new Set((Array.isArray(wanted) ? wanted : []).map(String))].filter((id) => known.has(id) && id !== conn.app_calendar_id);
	let appCal = conn.app_calendar_id;
	if (!appCal) appCal = await g.createCalendar(c, token, APP_CALENDAR_NAME, await timeZoneOf(db));
	const { error } = await db
		.from('connections')
		.update({ approved_calendars: ids, approved_at: new Date().toISOString(), app_calendar_id: appCal, last_error: null })
		.eq('id', conn.id);
	if (error) throw new Error('Could not save your approval.');
	return `Approved: reading ${ids.length} calendar${ids.length === 1 ? '' : 's'}, writing only to “${APP_CALENDAR_NAME}”.`;
}

/** Stops syncing until you approve again (when what it touches changes). */
export async function withdrawApproval(db: SupabaseClient): Promise<void> {
	await db.from('connections').update({ approved_at: null }).eq('provider', 'google');
}

/** Copies events in from the approved calendars (31 days back to 26 weeks ahead). Replaces the old copy. */
export async function pull(db: SupabaseClient, c: g.GoogleConfig): Promise<string> {
	const { conn, token } = await access(db, c);
	if (!conn.approved_at) throw new Error('Not approved.');
	const tz = await timeZoneOf(db);
	const today = todayIn(tz);
	const from = addDays(today, -BACK_DAYS);
	const to = addDays(today, SYNC_WEEKS * 7);
	const rows: DayRow[] = [];
	for (const cal of conn.approved_calendars) {
		if (cal === conn.app_calendar_id) continue; // never copy our own writes back in
		// A day extra at each end: these are UTC midnights, not yours (10:30 am in Adelaide).
		// eventToRows drops what falls outside your own days.
		const evs = await g.listEvents(c, token, cal, `${addDays(from, -1)}T00:00:00Z`, `${addDays(to, 2)}T00:00:00Z`, tz);
		for (const ev of evs) rows.push(...eventToRows(ev, cal, from, to));
	}
	const gone = await db.from('google_events').delete().not('id', 'is', null);
	if (gone.error) throw new Error('Could not replace the copied events.');
	for (let i = 0; i < rows.length; i += 500) {
		const { error } = await db.from('google_events').upsert(rows.slice(i, i + 500), { onConflict: 'user_id,calendar_id,google_id,day', ignoreDuplicates: true });
		if (error) throw new Error('Could not save the copied events.');
	}
	return `Copied ${rows.length} event${rows.length === 1 ? '' : 's'} in.`;
}

/** Writes your work blocks and app events into "Around the Sun" only. Adds, changes and removes. */
export async function push(db: SupabaseClient, c: g.GoogleConfig): Promise<string> {
	const { conn, token } = await access(db, c);
	const why = standingApproval(conn);
	if (why) throw new Error(why);
	const cal = conn.app_calendar_id as string; // the ONLY calendar ever written to
	const tz = await timeZoneOf(db);
	const from = todayIn(tz);
	const to = addDays(from, SYNC_WEEKS * 7);

	const [blocks, events, links] = await Promise.all([
		db.from('work_blocks').select('id, title, day, starts, ends, minutes').is('deleted_at', null).gte('day', from).lte('day', to),
		db.from('events').select('id, title, day, starts, ends').is('deleted_at', null).gte('day', from).lte('day', to),
		db.from('sync_links').select('id, kind, item_id, google_id, hash')
	]);
	const items: PushItem[] = [
		...(blocks.data ?? []).map((b) => ({ kind: 'block' as const, ...b })),
		...(events.data ?? []).map((e) => ({ kind: 'event' as const, ...e }))
	];
	const linkOf = new Map((links.data ?? []).map((l) => [`${l.kind}:${l.item_id}`, l]));
	let added = 0;
	let changed = 0;
	let removed = 0;

	for (const item of items) {
		const body = googleBody(item, tz);
		const hash = hashOf(body);
		const link = linkOf.get(`${item.kind}:${item.id}`);
		linkOf.delete(`${item.kind}:${item.id}`);
		if (link && link.hash === hash) continue;
		if (link && (await g.patchEvent(c, token, cal, link.google_id, body))) {
			await db.from('sync_links').update({ hash }).eq('id', link.id);
			changed++;
			continue;
		}
		const gid = await g.insertEvent(c, token, cal, body);
		if (link) await db.from('sync_links').update({ google_id: gid, hash }).eq('id', link.id);
		else await db.from('sync_links').insert({ kind: item.kind, item_id: item.id, google_id: gid, hash });
		added++;
	}
	// Anything linked that's no longer in the app (deleted, or now in the past) comes out of Google too,
	// except past items, which are left as a record.
	for (const link of linkOf.values()) {
		const table = link.kind === 'block' ? 'work_blocks' : 'events';
		const { data: still } = await db.from(table).select('day, deleted_at').eq('id', link.item_id).maybeSingle();
		if (still && !still.deleted_at && still.day < from) continue; // past: keep
		await g.deleteEvent(c, token, cal, link.google_id);
		await db.from('sync_links').delete().eq('id', link.id);
		removed++;
	}
	return `Google: ${added} added, ${changed} changed, ${removed} removed (Around the Sun calendar only).`;
}

/** Disconnect: cancel the app's access at Google, forget the key and the copied events. */
export async function disconnect(db: SupabaseClient, c: g.GoogleConfig): Promise<string> {
	const conn = await getConnection(db);
	if (!conn) return 'Google was not connected.';
	let note = '';
	try {
		await g.revoke(c, decryptToken(conn.refresh_token_enc, c.key));
	} catch {
		note = ' Google didn’t answer, so also remove access at myaccount.google.com → Security → Third-party access.';
	}
	await db.from('google_events').delete().not('id', 'is', null);
	await db.from('sync_links').delete().not('id', 'is', null);
	const { error } = await db.from('connections').delete().eq('id', conn.id);
	if (error) throw new Error('Could not remove the connection.');
	return `Disconnected. The key and copied events are gone; the “${APP_CALENDAR_NAME}” calendar stays in Google for you to delete.${note}`;
}

/**
 * Syncs if it's been more than 15 minutes. The screens open first, then ask for this behind
 * the page (components/GoogleSync.svelte → /calendar/sync). It's quiet: a failure only shows
 * as a status line. Goes through the gate as the calendar agent.
 *
 * One at a time (batch S-1): a sync first "claims" the connection with a single database
 * update, so two screens opening together can't both write the same event to Google.
 */
export const SYNC_EVERY_MINUTES = 15;
/** A sync that started this long ago and never finished was cut off: another may start. */
const STUCK_MINUTES = 10;
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

export type SyncOutcome = 'done' | 'failed' | 'busy' | 'not-due';

function isDue(conn: Connection): boolean {
	const old = (t: string | null) => !t || Date.now() - Date.parse(t) >= SYNC_EVERY_MINUTES * 60_000;
	return !!conn.approved_at && old(conn.last_sync_at) && old(conn.sync_started_at);
}

/** True if this caller may sync now. "Sync now" (force) may also retry straight after a failure. */
async function claimSync(db: SupabaseClient, conn: Connection, force: boolean): Promise<boolean> {
	const free = force
		? `sync_started_at.is.null,last_error.not.is.null,sync_started_at.lt.${minutesAgo(STUCK_MINUTES)}`
		: `sync_started_at.is.null,sync_started_at.lt.${minutesAgo(SYNC_EVERY_MINUTES)}`;
	let q = db.from('connections').update({ sync_started_at: new Date().toISOString(), last_error: null }).eq('id', conn.id).or(free);
	if (!force) q = q.or(`last_sync_at.is.null,last_sync_at.lt.${minutesAgo(SYNC_EVERY_MINUTES)}`);
	const { data, error } = await q.select('id');
	return !error && (data ?? []).length === 1;
}

export async function syncIfDue(db: SupabaseClient, gate: { run: (a: string) => Promise<{ status: string; reason?: string }> }, force = false): Promise<SyncOutcome> {
	const conn = await getConnection(db);
	if (!conn || !conn.approved_at) return 'not-due';
	if (await isPaused(db)) return 'not-due'; // paused (or can't tell): stay stopped, quietly
	if (!force && !isDue(conn)) return 'not-due';
	if (!(await claimSync(db, conn, force))) return 'busy';
	for (const action of ['calendar.pull', 'calendar.push']) {
		const r = await gate.run(action).catch((e: unknown) => ({ status: 'failed', reason: e instanceof Error ? e.message : undefined }));
		if (r.status !== 'done') {
			// "Last synced" stays as it was: this one didn't finish.
			await db.from('connections').update({ last_error: (r.reason ?? 'Sync failed.').slice(0, 500) }).eq('id', conn.id);
			return 'failed';
		}
	}
	await db.from('connections').update({ last_sync_at: new Date().toISOString(), sync_started_at: null, last_error: null }).eq('id', conn.id);
	return 'done';
}

/** For the screens: is a sync due, and one quiet line about how it's going. Null = not connected. */
export async function googleState(db: SupabaseClient): Promise<{ due: boolean; line: string; problem: boolean } | null> {
	const conn = await getConnection(db);
	if (!conn) return null;
	return { due: isDue(conn), ...googleLine(conn, Date.now()) };
}

export function googleLine(conn: Pick<Connection, 'approved_at' | 'last_sync_at' | 'last_error'>, now: number): { line: string; problem: boolean } {
	if (conn.last_error === g.SIGN_IN_AGAIN) return { line: 'Google stopped syncing. Sign in again in Settings.', problem: true };
	if (!conn.approved_at) return { line: 'Google is connected but not syncing. Approve it in Settings.', problem: true };
	const mins = conn.last_sync_at ? Math.max(0, Math.floor((now - Date.parse(conn.last_sync_at)) / 60_000)) : null;
	const ago = mins === null ? 'not synced yet' : mins < 1 ? 'synced just now' : mins < 60 ? `synced ${mins} min ago` : mins < 2880 ? `synced ${Math.floor(mins / 60)} h ago` : `synced ${Math.floor(mins / 1440)} days ago`;
	if (conn.last_error) return { line: `Google didn’t sync last time (${ago}). Details in Settings.`, problem: true };
	return { line: `Google: ${ago}.`, problem: false };
}

export interface GoogleEventRow {
	id: string;
	title: string;
	day: string;
	starts: string | null;
	ends: string | null;
}

/** The copied Google events between two days. Never waits for Google (batch S-1). */
export async function googleEventsFor(db: SupabaseClient, from: string, to: string): Promise<GoogleEventRow[]> {
	const { data } = await db.from('google_events').select('id, title, day, starts, ends').gte('day', from).lte('day', to).order('day').order('starts', { nullsFirst: true });
	return (data ?? []) as GoogleEventRow[];
}
