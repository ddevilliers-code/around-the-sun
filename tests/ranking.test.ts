// Dump order and "what day is it" (no database needed).
import { describe, expect, it } from 'vitest';
import { compareDump, needsSorting } from '../src/lib/ranking.ts';
import { shortDate, todayIn } from '../src/lib/days.ts';

const t = (rank: string | null, due_date: string | null, created_at: string) => ({ rank, due_date, created_at });

describe('Dump order', () => {
	it('time-sensitive, then important, then less important', () => {
		const list = [t('less_important', null, '1'), t('important', null, '2'), t('time_sensitive', null, '3')];
		expect(list.sort(compareDump).map((x) => x.rank)).toEqual(['time_sensitive', 'important', 'less_important']);
	});

	it('within a rank: earliest due date first, no due date last, then oldest first', () => {
		const list = [
			t('important', null, '2026-01-01'),
			t('important', '2026-12-05', '2026-01-03'),
			t('important', '2026-12-01', '2026-01-04'),
			t('important', null, '2026-01-02')
		];
		expect(list.sort(compareDump).map((x) => `${x.due_date}|${x.created_at}`)).toEqual([
			'2026-12-01|2026-01-04',
			'2026-12-05|2026-01-03',
			'null|2026-01-01',
			'null|2026-01-02'
		]);
	});

	it('an item without a category or rank is still "To sort"', () => {
		expect(needsSorting({ category_id: null, rank: 'important' })).toBe(true);
		expect(needsSorting({ category_id: 'x', rank: null })).toBe(true);
		expect(needsSorting({ category_id: 'x', rank: 'important' })).toBe(false);
	});
});

describe('"Today" is worked out in Adelaide time', () => {
	it('11:59 pm and 12:01 am are different days (summer, daylight saving +10:30)', () => {
		// 28 Nov 2026 23:59 in Adelaide = 13:29 UTC
		expect(todayIn('Australia/Adelaide', new Date('2026-11-28T13:29:00Z'))).toBe('2026-11-28');
		expect(todayIn('Australia/Adelaide', new Date('2026-11-28T13:31:00Z'))).toBe('2026-11-29');
	});

	it('handles winter time (no daylight saving, +9:30)', () => {
		// 15 Jun 2026 23:59 in Adelaide = 14:29 UTC
		expect(todayIn('Australia/Adelaide', new Date('2026-06-15T14:29:00Z'))).toBe('2026-06-15');
		expect(todayIn('Australia/Adelaide', new Date('2026-06-15T14:31:00Z'))).toBe('2026-06-16');
	});

	it('not the server’s day: late morning UTC is already the next day in Adelaide', () => {
		expect(todayIn('Australia/Adelaide', new Date('2026-11-28T20:00:00Z'))).toBe('2026-11-29');
	});

	it('a broken time zone setting falls back to Adelaide', () => {
		expect(todayIn('Not/AZone', new Date('2026-11-28T13:31:00Z'))).toBe('2026-11-29');
	});
});

describe('Friendly dates', () => {
	it('show the year only when it isn’t this year', () => {
		expect(shortDate('2026-11-28', 2026)).not.toContain('2026');
		expect(shortDate('2027-11-28', 2026)).toContain('2027');
	});
});
