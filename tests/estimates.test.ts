// Estimate maths (no database needed).
import { describe, expect, it } from 'vitest';
import { estimateFor, learn, median, sameTaskKey } from '../src/lib/estimates.ts';

const s = (title: string, minutes: number, at: string, quantity: number | null = null) => ({ title, minutes, at, quantity });
const task = (title: string, extra: { estimate_minutes?: number | null; quantity?: number | null } = {}) => ({
	title,
	estimate_minutes: null,
	quantity: null,
	...extra
});

describe('Same task', () => {
	it('ignores capitals and extra spaces', () => {
		expect(sameTaskKey('  Reply to   Emails ')).toBe(sameTaskKey('reply to emails'));
	});
	it('repeating-task copies share the title, so they count as the same task', () => {
		const l = learn([s('Weekly report', 40, '2026-11-01'), s('Weekly report', 50, '2026-11-08')]);
		expect(l.get('weekly report')).toEqual({ perItem: 45, runs: 2 });
	});
});

describe('Learning', () => {
	it('uses the median, so one odd run does not throw it off', () => {
		expect(median([20, 25, 30, 200, 22])).toBe(25);
		expect(median([10, 20])).toBe(15);
	});
	it('only the last 5 finished runs count', () => {
		const old = Array.from({ length: 5 }, (_, i) => s('Blog post', 120, `2026-10-0${i + 1}`));
		const recent = Array.from({ length: 5 }, (_, i) => s('Blog post', 60, `2026-11-0${i + 1}`));
		expect(learn([...old, ...recent]).get('blog post')).toEqual({ perItem: 60, runs: 5 });
	});
	it('learns per item and multiplies by quantity', () => {
		const l = learn([s('Reply to emails', 20, '2026-11-01', 10), s('Reply to emails', 6, '2026-11-02', 2)]);
		// 2 min per email and 3 min per email → median 2.5 per email
		expect(estimateFor(task('Reply to emails', { quantity: 10 }), l)).toMatchObject({ minutes: 25, source: 'learned' });
		expect(estimateFor(task('Reply to emails', { quantity: 2 }), l).minutes).toBe(5);
		expect(estimateFor(task('Reply to emails'), l).minutes).toBe(3); // no quantity = 1
	});
});

describe('Which estimate wins, with its label', () => {
	const l = learn([s('Gym', 50, '2026-11-01')]);
	it('your own time beats learned', () => {
		expect(estimateFor(task('Gym', { estimate_minutes: 45 }), l)).toMatchObject({ minutes: 45, source: 'set', label: '45 min · you set' });
	});
	it('learned beats the default, and says how many runs', () => {
		expect(estimateFor(task('Gym'), l)).toMatchObject({ minutes: 50, source: 'learned', label: '≈ 50 min · learned from 1 run' });
	});
	it('nothing to go on: the 30-min default, labelled as an estimate', () => {
		expect(estimateFor(task('Something new'), l)).toMatchObject({ minutes: 30, source: 'default', label: '30 min · estimate' });
	});
});
