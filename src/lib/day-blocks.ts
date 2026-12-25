// The day-blocks strip: one square per stretch of the time you're awake (an hour, or half an
// hour on Today and in the top bar since batch Z-2).
// Each block is: done (already past), fixed (an event is on), now, or free.
import { toMinutes } from './load-check.ts';

export type BlockState = 'past' | 'fixed' | 'now' | 'free';

export interface DayBlock {
	hour: number;
	/** Minutes since midnight where this block starts. */
	at: number;
	state: BlockState;
	/** The event's title for fixed blocks (first one if several). */
	label: string | null;
}

type Fixed = { title: string; starts: string; ends: string };

/**
 * @param wake, sleep   "HH:MM" awake hours for the day
 * @param events        fixed events that day ("HH:MM" or "HH:MM:SS")
 * @param nowMinutes    minutes since midnight where the person lives, or null if the day isn't today
 * @param step          minutes in one block (60, or 30 for half-hour blocks)
 */
export function dayBlocks(wake: string, sleep: string, events: Fixed[], nowMinutes: number | null, step = 60): DayBlock[] {
	const first = Math.floor(toMinutes(wake) / 60) * 60;
	const last = Math.ceil(toMinutes(sleep) / 60) * 60; // exclusive
	const blocks: DayBlock[] = [];
	for (let start = first; start < last; start += step) {
		const end = start + step;
		const ev = events.find((e) => toMinutes(e.starts) < end && toMinutes(e.ends) > start);
		let state: BlockState;
		if (nowMinutes !== null && nowMinutes >= start && nowMinutes < end) state = 'now';
		else if (nowMinutes !== null && end <= nowMinutes) state = 'past';
		else if (ev) state = 'fixed';
		else state = 'free';
		blocks.push({ hour: Math.floor(start / 60), at: start, state, label: ev ? ev.title : null });
	}
	return blocks;
}

/** "09:05" from minutes since midnight. */
export const clock = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** A piece of writing under (or over) the strip. It is drawn from block `from` up to block `to`
 *  and cut off there, so two of them can never run into each other. */
export interface StripSpan {
	from: number;
	to: number;
	/** True when it was moved left to fit before the strip's end (it is drawn right-aligned then). */
	end: boolean;
}

export interface StripLabel extends StripSpan {
	/** "09:30": when the event starts, or the time now. */
	time: string;
	/** The event's name. For "now": what is on right now, when that event has no label of its own. */
	text: string;
	now: boolean;
}

/** The fewest blocks a label keeps to itself. */
export const NOW_ROOM = 2;
export const EVENT_ROOM = 3;

/**
 * Batch Z-2: the words under the strip ("now 08:40", "09:30 Dentist"), placed so they never
 * overlap. Before, the labels were centred under their hour and ran into each other
 * ("DENTIST CHLUNCH WITH"). Now each one gets the blocks from its own start to the next
 * label's start and is cut off there. "Now" always shows. An event that would start inside
 * another label's room is left out here; its block still says what it is when you point at
 * it, and Today's timeline lists everything.
 */
export function stripLabels(blocks: DayBlock[], events: Fixed[], nowMinutes: number | null): StripLabel[] {
	const n = blocks.length;
	if (n < 2) return [];
	const first = blocks[0].at;
	const step = blocks[1].at - first;
	const last = first + n * step;
	const cell = (m: number) => Math.min(n - 1, Math.max(0, Math.floor((m - first) / step)));
	type Draft = { col: number; s: number; room: number; time: string; text: string; now: boolean };
	// A label near the end of the day starts early enough to keep its room.
	const draft = (col: number, room: number, time: string, text: string, now: boolean): Draft => ({ col, s: Math.max(0, Math.min(col, n - room)), room, time, text, now });

	const on = nowMinutes !== null && nowMinutes >= first && nowMinutes < last ? nowMinutes : null;
	const nowLabel = on === null ? null : draft(cell(on), NOW_ROOM, clock(on), '', true);

	const kept: Draft[] = [];
	let free = 0; // the first block the next event's label may start at
	const inDay = events
		.map((e) => ({ at: toMinutes(e.starts), ends: toMinutes(e.ends), title: e.title }))
		.filter((e) => e.ends > first && e.at < last)
		.sort((a, b) => a.at - b.at);
	for (const e of inDay) {
		const d = draft(cell(Math.max(e.at, first)), EVENT_ROOM, clock(e.at), e.title, false);
		if (nowLabel && d.s < nowLabel.s + nowLabel.room && d.s + d.room > nowLabel.s) continue; // "now" keeps its place
		if (d.s < free) continue;
		kept.push(d);
		free = d.s + d.room;
	}
	if (nowLabel && on !== null) {
		// What's on right now is named beside "now" when its own label didn't fit.
		const current = inDay.find((e) => e.at <= on && e.ends > on);
		if (current && !kept.some((d) => d.text === current.title && d.time === clock(current.at))) nowLabel.text = current.title;
		kept.push(nowLabel);
	}
	kept.sort((a, b) => a.s - b.s);
	return kept.map((d, i) => ({ from: d.s, to: kept[i + 1]?.s ?? n, end: d.s < d.col, time: d.time, text: d.text, now: d.now }));
}

/** The hours written over the strip: the first, then every third, and the hour the day ends. */
export function hourMarks(blocks: DayBlock[], every = 3): (StripSpan & { text: string })[] {
	const n = blocks.length;
	if (n < 2) return [];
	const first = blocks[0].at;
	const step = blocks[1].at - first;
	const perHour = Math.max(1, Math.round(60 / step));
	const room = 2; // blocks an hour's two digits keep to themselves
	const hh = (minutes: number) => String(Math.floor(minutes / 60) % 24).padStart(2, '0');
	const endAt = Math.max(0, n - room);
	const marks: { from: number; text: string; end: boolean }[] = [];
	for (let col = 0; col + room <= endAt; col += every * perHour) marks.push({ from: col, text: hh(first + col * step), end: false });
	marks.push({ from: endAt, text: hh(first + n * step), end: true });
	return marks.map((m, i) => ({ ...m, to: marks[i + 1]?.from ?? n }));
}

/**
 * Minutes into your day right now, in the given time zone. Past midnight and before your day ends
 * (`dayEndsAt`, 3 am unless you changed it) it is still the same day, so the count runs on: half
 * past midnight is 24 h 30, after everything, and not the start of a fresh day.
 */
export function minutesNowIn(timeZone: string, now = new Date(), dayEndsAt = '00:00'): number {
	const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
	const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
	const minutes = get('hour') * 60 + get('minute');
	return minutes < toMinutes(dayEndsAt) ? minutes + 24 * 60 : minutes;
}
