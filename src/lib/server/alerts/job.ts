// The alerts job, written so every part can be swapped in tests (where "what's due" comes
// from, and how an alert is sent). Real wiring: routes/api/cron/alerts, called every
// 5 minutes by the schedule in Supabase.
//
// The database decides what is due (each person's settings, time zone, quiet hours, the
// pause switch, one a day). This only sends what it is handed and reports back honestly:
// "sent" only when an alert service actually took it.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ALERT_KINDS, alertText, pushEndpointOk, type AlertKind } from '../../alerts.ts';
import { isPaused, writeLog } from '../safety/shared.ts';
import { no, ok, type Result } from '../result.ts';
import { liveOrLocal } from '../where.ts';
import type { Device, Sender } from './send.ts';

export type Claim = { send_id: string; user_id: string; kind: string; due_count: number; devices: Device[] };
export type Report = { send_id: string; sent: number; failed: number; gone: string[] };

export interface AlertSource {
	/** The alerts due right now, each marked as handed out (so never twice in a day). */
	claim(): Promise<Claim[]>;
	/** What happened to each. The database logs it for that person and removes "gone" devices. */
	report(results: Report[]): Promise<void>;
}

export type AlertSummary = { claimed: number; sent: number; failed: number; gone: number };

/**
 * Who may start the job: only the live app, only with the secret. Returns the refusal, or
 * null when it may run. (Kept apart from the web address so the tests can call it.)
 */
export function alertsRefusal(env: { VERCEL?: string; VERCEL_ENV?: string; ALERTS_SECRET?: string }, authorization: string | null): { status: number; message: string } | null {
	if (!liveOrLocal(env)) return { status: 403, message: 'Alerts only go out from the live app.' };
	if (!env.ALERTS_SECRET || env.ALERTS_SECRET.length < 32) return { status: 503, message: 'Alerts are not set up yet.' };
	if (authorization !== `Bearer ${env.ALERTS_SECRET}`) return { status: 401, message: 'Not allowed.' };
	return null;
}

export async function runAlerts(source: AlertSource, send: Sender): Promise<AlertSummary> {
	const summary: AlertSummary = { claimed: 0, sent: 0, failed: 0, gone: 0 };
	const claims = await source.claim();
	const reports: Report[] = [];
	for (const c of claims) {
		summary.claimed++;
		const r: Report = { send_id: c.send_id, sent: 0, failed: 0, gone: [] };
		if ((ALERT_KINDS as readonly string[]).includes(c.kind)) {
			const payload = alertText(c.kind as AlertKind, c.due_count);
			for (const d of c.devices ?? []) {
				let outcome: Awaited<ReturnType<Sender>> = 'failed';
				// A device address that isn't one of the alert services is never called.
				if (pushEndpointOk(d.endpoint)) outcome = await send(d, payload).catch(() => 'failed' as const);
				if (outcome === 'sent') r.sent++;
				else if (outcome === 'gone') r.gone.push(d.id);
				else r.failed++;
			}
		} else {
			r.failed = (c.devices ?? []).length; // an unknown kind is never sent
		}
		summary.sent += r.sent;
		summary.failed += r.failed;
		summary.gone += r.gone.length;
		reports.push(r);
	}
	if (reports.length) await source.report(reports);
	return summary;
}

/** The real source: the two database functions that only open with the secret. */
export function rpcSource(db: SupabaseClient, secret: string): AlertSource {
	return {
		async claim() {
			const { data, error } = await db.rpc('alerts_claim', { p_secret: secret });
			if (error) throw new Error(`Could not read what is due: ${error.message}`);
			return (data ?? []) as Claim[];
		},
		async report(results) {
			const { error } = await db.rpc('alerts_report', { p_secret: secret, p_results: results });
			if (error) throw new Error(`Could not record what was sent: ${error.message}`);
		}
	};
}

const TEST_ALERTS_PER_HOUR = 5;

/**
 * "Send me a test alert": your own press, to this device only. The pause-all switch stops
 * it too. Logged either way. `send` is null when alerts aren't set up here (or this is a
 * test version, which never sends).
 */
export async function sendTestAlert(db: SupabaseClient, send: Sender | null, endpoint: string): Promise<Result> {
	if (await isPaused(db)) {
		await writeLog(db, { agent: 'alerts', action: 'test alert', result: 'blocked', detail: 'Paused: the kill switch is on. Nothing was sent.' });
		return no('Everything is paused, so no alerts go out. Switch it back on in Settings first.');
	}
	if (!send) return no('Alerts aren’t set up on this version of the app.');
	const { data: device } = await db.from('push_devices').select('id, endpoint, p256dh, auth').eq('endpoint', endpoint).maybeSingle();
	if (!device) return no('Turn on alerts on this device first.');
	const since = new Date(Date.now() - 3600_000).toISOString();
	const { count } = await db.from('activity_log').select('id', { count: 'exact', head: true }).eq('agent', 'alerts').eq('action', 'test alert').gte('at', since);
	if ((count ?? 0) >= TEST_ALERTS_PER_HOUR) return no('That’s enough test alerts for now. Try again in an hour.');

	const outcome = await send(device as Device, alertText('test')).catch(() => 'failed' as const);
	if (outcome === 'sent') {
		await writeLog(db, { agent: 'alerts', action: 'test alert', result: 'done', detail: 'Sent to this device.' });
		return ok('Sent. It should arrive within a few seconds.');
	}
	if (outcome === 'gone') await db.from('push_devices').delete().eq('id', device.id);
	await writeLog(db, { agent: 'alerts', action: 'test alert', result: 'failed', detail: outcome === 'gone' ? 'This device no longer accepts alerts; it was removed.' : 'Could not be sent.' });
	return no(outcome === 'gone' ? 'This device no longer accepts alerts. Turn them on again.' : 'It couldn’t be sent. Try again in a minute.');
}
