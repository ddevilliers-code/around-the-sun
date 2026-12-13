// Alerts you choose (batch O-4, Dave, 11 Dec 2026). One list of the kinds, the defaults,
// the checks and the wording, shared by Settings, the server and the tests.
// The rule (CLAUDE.md section 8): the app sends only the alerts you switched on in
// Settings → Alerts. Everything is off until switched on. The kinds are fixed.

/** The kinds that can be sent today. Calendar reminders are a named kind in the rule, not built yet. */
export const ALERT_KINDS = ['morning', 'due'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export type AlertSettings = {
	morning: { on: boolean; time: string; days: number[] };
	due: { on: boolean; time: string };
	quiet: { on: boolean; from: string; to: string };
};

/** A clock time written 07:05. */
export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Monday = 1 … Sunday = 7 (the database's own numbering). */
export const ALERT_DAYS = [
	{ n: 1, label: 'Mon' },
	{ n: 2, label: 'Tue' },
	{ n: 3, label: 'Wed' },
	{ n: 4, label: 'Thu' },
	{ n: 5, label: 'Fri' },
	{ n: 6, label: 'Sat' },
	{ n: 7, label: 'Sun' }
] as const;
const EVERY_DAY = ALERT_DAYS.map((d) => d.n);

/** Everything off. The morning time starts at your usual wake time. */
export function alertDefaults(usualWake = '07:00'): AlertSettings {
	const wake = HHMM.test(usualWake.slice(0, 5)) ? usualWake.slice(0, 5) : '07:00';
	return {
		morning: { on: false, time: wake, days: [...EVERY_DAY] },
		due: { on: false, time: '08:00' },
		quiet: { on: false, from: '21:00', to: '07:00' }
	};
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const time = (v: unknown, fallback: string) => (typeof v === 'string' && HHMM.test(v) ? v : fallback);
const days = (v: unknown, fallback: number[]) => (Array.isArray(v) ? EVERY_DAY.filter((n) => v.includes(n)) : fallback);

/** Reads what's saved, filling gaps with the defaults. Anything odd counts as off. */
export function readAlertSettings(raw: unknown, usualWake = '07:00'): AlertSettings {
	const d = alertDefaults(usualWake);
	const s = obj(raw);
	const m = obj(s.morning);
	const due = obj(s.due);
	const q = obj(s.quiet);
	return {
		morning: { on: m.on === true, time: time(m.time, d.morning.time), days: days(m.days, d.morning.days) },
		due: { on: due.on === true, time: time(due.time, d.due.time) },
		quiet: { on: q.on === true, from: time(q.from, d.quiet.from), to: time(q.to, d.quiet.to) }
	};
}

/** Reads the Settings form. Returns the reason in plain words if something is wrong. */
export function parseAlertForm(f: FormData): { ok: true; settings: AlertSettings } | { ok: false; message: string } {
	const t = (key: string) => String(f.get(key) ?? '').slice(0, 5);
	const on = (key: string) => f.get(key) === 'on';
	const settings: AlertSettings = {
		morning: { on: on('morning_on'), time: t('morning_time'), days: EVERY_DAY.filter((n) => f.getAll('morning_days').map(String).includes(String(n))) },
		due: { on: on('due_on'), time: t('due_time') },
		quiet: { on: on('quiet_on'), from: t('quiet_from'), to: t('quiet_to') }
	};
	for (const v of [settings.morning.time, settings.due.time, settings.quiet.from, settings.quiet.to]) {
		if (!HHMM.test(v)) return { ok: false, message: 'Pick a time for each alert and for quiet hours.' };
	}
	if (settings.morning.on && settings.morning.days.length === 0) return { ok: false, message: 'Pick at least one day for the morning check-in.' };
	if (settings.quiet.on && settings.quiet.from === settings.quiet.to) return { ok: false, message: 'Quiet hours need a different start and end.' };
	return { ok: true, settings };
}

export type AlertPayload = { title: string; body: string; url: string; tag: string };

/**
 * What an alert says. Short and fixed: no task names, no money, nothing personal on a
 * lock screen. Tapping it opens Today (where the morning check-in waits).
 */
export function alertText(kind: AlertKind | 'test', dueCount = 0): AlertPayload {
	if (kind === 'morning') return { title: 'Morning check-in', body: 'Light up your three.', url: '/today', tag: 'morning' };
	if (kind === 'due') return { title: 'Around the Sun', body: `${dueCount} thing${dueCount === 1 ? '' : 's'} due today.`, url: '/today', tag: 'due' };
	return { title: 'Around the Sun', body: 'Test alert: this device is set up.', url: '/settings', tag: 'test' };
}

/**
 * Alerts only ever go to the phone and browser makers' own alert services (Apple, Google,
 * Mozilla, Microsoft). The database has the same rule (0039): nothing else is ever called.
 */
const PUSH_HOSTS = ['push.apple.com', 'fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com'];
export function pushEndpointOk(endpoint: unknown): endpoint is string {
	if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
	let url: URL;
	try {
		url = new URL(endpoint);
	} catch {
		return false;
	}
	if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
	return PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
}

/** A friendly name for the device list, guessed from the browser. */
export function deviceLabel(userAgent: string): string {
	const ua = userAgent.toLowerCase();
	if (ua.includes('iphone')) return 'iPhone';
	if (ua.includes('ipad')) return 'iPad';
	if (ua.includes('android')) return ua.includes('mobile') ? 'Android phone' : 'Android tablet';
	if (ua.includes('windows')) return 'Windows PC';
	if (ua.includes('mac os') || ua.includes('macintosh')) return 'Mac';
	if (ua.includes('linux')) return 'Linux PC';
	return 'This device';
}

/** One line of your own alert history (alert_sends): what was handed out, and what happened. */
export interface AlertSendRow {
	kind: string;
	day: string;
	claimed_at: string;
	result: string;
}

/**
 * Batch Q-1: the "last sent" line beside each alert in Settings. Only a line whose result is
 * "sent" is called sent; a failed, paused or unanswered one says so. Never guessed.
 */
export function lastSentLine(rows: AlertSendRow[], kind: AlertKind, timeZone: string): string {
	const mine = rows.filter((r) => r.kind === kind).sort((a, b) => b.claimed_at.localeCompare(a.claimed_at));
	const when = (at: string) => {
		try {
			return new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(at));
		} catch {
			return at.slice(0, 16).replace('T', ' ') + ' UTC';
		}
	};
	const sent = mine.find((r) => r.result === 'sent');
	const newest = mine[0];
	if (!newest) return 'Not sent yet.';
	const base = sent ? `Last sent: ${when(sent.claimed_at)}.` : 'Not sent yet.';
	if (newest === sent) return base;
	const why = newest.result === 'failed' ? 'the newest try failed' : newest.result === 'paused' ? 'the newest one was held by Pause everything' : 'the newest one has no result yet';
	return `${base} On ${when(newest.claimed_at)} ${why}.`;
}
