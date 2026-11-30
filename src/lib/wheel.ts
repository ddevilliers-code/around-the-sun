// Wheel pickers (ADD-LATER item 19): turning minutes and "HH:MM" into wheel positions
// and back. Minutes move in steps of 5. Plain code, no database.

export const MINUTE_STEP = 5;
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** 95 → { h: 1, m: 35 }. Rounded to 5 minutes; never below 0 or above 24 h. */
export function minutesToParts(total: number | null | undefined): { h: number; m: number } {
	const t = Math.min(24 * 60, Math.max(0, roundTo(Number(total) || 0, MINUTE_STEP)));
	return { h: Math.floor(t / 60), m: t % 60 };
}

export const partsToMinutes = (h: number, m: number) => h * 60 + m;

/** "09:07" → { h: 9, m: 5 }. A time that rounds up to the next hour carries over (23:58 stays 23:55). */
export function timeToParts(t: string | null | undefined): { h: number; m: number } {
	const [hh, mm] = String(t ?? '').split(':').map(Number);
	if (!Number.isFinite(hh) || !Number.isFinite(mm)) return { h: 9, m: 0 };
	let m = roundTo(mm, MINUTE_STEP);
	let h = hh;
	if (m === 60) (m = 0), (h += 1);
	if (h > 23) (h = 23), (m = 55);
	return { h, m };
}

export const partsToTime = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export const range = (from: number, to: number, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
