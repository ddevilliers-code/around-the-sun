// The day-blocks strip on Today: one square per waking hour.
// Each hour is: done (already past), fixed (an event is on), now, or free.
import { toMinutes } from './load-check.ts';

export type BlockState = 'past' | 'fixed' | 'now' | 'free';

export interface DayBlock {
	hour: number;
	state: BlockState;
	/** The event's title for fixed hours (first one if several). */
	label: string | null;
}

/**
 * @param wake, sleep   "HH:MM" awake hours for the day
 * @param events        fixed events that day ("HH:MM" or "HH:MM:SS")
 * @param nowMinutes    minutes since midnight where the person lives, or null if the day isn't today
 */
export function dayBlocks(
	wake: string,
	sleep: string,
	events: { title: string; starts: string; ends: string }[],
	nowMinutes: number | null
): DayBlock[] {
	const first = Math.floor(toMinutes(wake) / 60);
	const last = Math.ceil(toMinutes(sleep) / 60); // exclusive
	const blocks: DayBlock[] = [];
	for (let h = first; h < last; h++) {
		const start = h * 60;
		const end = start + 60;
		const ev = events.find((e) => toMinutes(e.starts) < end && toMinutes(e.ends) > start);
		let state: BlockState;
		if (nowMinutes !== null && nowMinutes >= start && nowMinutes < end) state = 'now';
		else if (nowMinutes !== null && end <= nowMinutes) state = 'past';
		else if (ev) state = 'fixed';
		else state = 'free';
		blocks.push({ hour: h, state, label: ev ? ev.title : null });
	}
	return blocks;
}

/** Minutes since midnight right now, in the given time zone. */
export function minutesNowIn(timeZone: string, now = new Date()): number {
	const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
	const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
	return get('hour') * 60 + get('minute');
}
