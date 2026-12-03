// Working out "today" where the person lives, not where the server is.
import { addDays } from './recurrence.ts';

export const DEFAULT_TIME_ZONE = 'Australia/Adelaide';

export function isValidTimeZone(tz: string): boolean {
	try {
		new Intl.DateTimeFormat('en-AU', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

/** The day ends at 3 am unless you change it in Settings (batch I-0, Dave's pick). */
/** Full weekday names, Monday first (1 = Monday, as in recurrence.ts). */
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const DEFAULT_DAY_END = '03:00';

/** The choices in Settings: midnight to 5 am. */
export const DAY_END_CHOICES = ['00:00', '01:00', '02:00', '03:00', '04:00', '05:00'];

/** "midnight", "3 am": a day-end time in words. */
export const dayEndLabel = (t: string) => (t.startsWith('00:') ? 'midnight' : `${Number(t.slice(0, 2))} am`);

/**
 * The date (YYYY-MM-DD) it is right now in the given time zone. Before `dayEndsAt`
 * ("03:00" = 3 am) it's still the day before: at 12:40 am you're still in yesterday,
 * so a late habit tick or a late review counts for the day you haven't slept on yet.
 */
export function todayIn(timeZone: string, now: Date = new Date(), dayEndsAt = '00:00'): string {
	const tz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
	const parts = new Intl.DateTimeFormat('en-AU', {
		timeZone: tz,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	const date = `${get('year')}-${get('month')}-${get('day')}`;
	return `${get('hour')}:${get('minute')}` < dayEndsAt.slice(0, 5) ? addDays(date, -1) : date;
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
