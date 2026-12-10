// Batch O-3: when the morning check-in shows. Once a day, from your wake time on, until you
// press "Start my day" or Skip. Before your wake time (a late night) it stays out of the way.
export function checkinDue(o: { lastDone: string | null; today: string; now: string; wake: string }): boolean {
	if (o.lastDone && o.lastDone >= o.today) return false;
	return o.now.slice(0, 5) >= o.wake.slice(0, 5);
}

/** At most three can be lit. */
export const LIGHT_UP_MAX = 3;

/** The 24-hour clock time now in a zone, "HH:MM". */
export const clockIn = (tz: string, now = new Date()) =>
	new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
