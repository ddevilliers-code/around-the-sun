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

/**
 * Time zones offered in Settings (batch M-0): every Australian one, then nearby and big ones.
 * Daylight saving is handled by the zone itself (Adelaide is +9:30 or +10:30).
 */
export const TIME_ZONE_CHOICES: readonly { value: string; label: string }[] = Object.freeze([
	{ value: 'Australia/Adelaide', label: 'Adelaide' },
	{ value: 'Australia/Darwin', label: 'Darwin' },
	{ value: 'Australia/Brisbane', label: 'Brisbane' },
	{ value: 'Australia/Sydney', label: 'Sydney, Canberra' },
	{ value: 'Australia/Melbourne', label: 'Melbourne' },
	{ value: 'Australia/Hobart', label: 'Hobart' },
	{ value: 'Australia/Perth', label: 'Perth' },
	{ value: 'Australia/Broken_Hill', label: 'Broken Hill' },
	{ value: 'Australia/Lord_Howe', label: 'Lord Howe Island' },
	{ value: 'Pacific/Auckland', label: 'Auckland' },
	{ value: 'Asia/Singapore', label: 'Singapore' },
	{ value: 'Asia/Makassar', label: 'Bali' },
	{ value: 'Asia/Tokyo', label: 'Tokyo' },
	{ value: 'Asia/Dubai', label: 'Dubai' },
	{ value: 'Europe/London', label: 'London' },
	{ value: 'Europe/Paris', label: 'Paris, Berlin, Rome' },
	{ value: 'America/New_York', label: 'New York' },
	{ value: 'America/Los_Angeles', label: 'Los Angeles' },
	{ value: 'UTC', label: 'UTC' }
]);
export const isTimeZoneChoice = (v: unknown) => TIME_ZONE_CHOICES.some((z) => z.value === v) && isValidTimeZone(String(v));
export const timeZoneLabel = (v: string) => TIME_ZONE_CHOICES.find((z) => z.value === v)?.label ?? v;

/** The time now in a zone, like "9:30 pm". */
export const timeNowIn = (tz: string, now = new Date()) =>
	new Intl.DateTimeFormat('en-AU', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(now);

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

/**
 * The app was left open and the day it was read for is over: your day, which ends at 3 am unless
 * you changed that.
 */
export const dayTurned = (read: { today: string; timeZone: string; dayEndsAt: string }, now: Date = new Date()): boolean => todayIn(read.timeZone, now, read.dayEndsAt) > read.today;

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
