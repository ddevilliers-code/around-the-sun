// Working out "today" where the person lives, not where the server is.

export const DEFAULT_TIME_ZONE = 'Australia/Adelaide';

export function isValidTimeZone(tz: string): boolean {
	try {
		new Intl.DateTimeFormat('en-AU', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

/** The date (YYYY-MM-DD) it is right now in the given time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
	const tz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
	const parts = new Intl.DateTimeFormat('en-AU', {
		timeZone: tz,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(now);
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Friendly date like "Sat 28 Nov", with the year added when it isn't this year ("Sun 28 Nov 2027"). */
export function shortDate(isoDate: string, thisYear: number = new Date().getFullYear()): string {
	const [y, m, d] = isoDate.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-AU', {
		timeZone: 'UTC',
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		...(y !== thisYear ? { year: 'numeric' } : {})
	});
}
