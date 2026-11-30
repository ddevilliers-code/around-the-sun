// Batch A helpers (SPEC v0.8): tap-to-rank, favourite categories, search, day order.
import { describe, expect, it } from 'vitest';
import { nextRank } from '../src/lib/ranking.ts';
import { favouriteCategories, pickable, searchCategories } from '../src/lib/categories.ts';
import { moveItem, sortDay } from '../src/lib/dump-sort.ts';

describe('Tapping the flag', () => {
	it('starts at red, then yellow, green and round again', () => {
		expect(nextRank(null)).toBe('time_sensitive');
		expect(nextRank('time_sensitive')).toBe('important');
		expect(nextRank('important')).toBe('less_important');
		expect(nextRank('less_important')).toBe('time_sensitive');
		expect(nextRank('nonsense')).toBe('time_sensitive');
	});
});

const cats = [
	{ id: 'w', name: 'Work' },
	{ id: 'h', name: 'Home' },
	{ id: 'f', name: 'Friends & social' },
	{ id: 'p', name: 'Pets', hidden: true },
	{ id: 'a', name: 'Admin' }
];

describe('Favourite categories', () => {
	it('most used first, ties in list order, unused and hidden left out, at most N', () => {
		const used = [
			{ category_id: 'a' }, { category_id: 'a' }, { category_id: 'h' }, { category_id: 'w' },
			{ category_id: 'p' }, { category_id: 'p' }, { category_id: 'p' }, { category_id: null }
		];
		expect(favouriteCategories(cats, used).map((c) => c.id)).toEqual(['a', 'w', 'h']);
		expect(favouriteCategories(cats, used, 2).map((c) => c.id)).toEqual(['a', 'w']);
		expect(favouriteCategories(cats, [])).toEqual([]);
	});

	it('hidden categories are not pickable unless already chosen', () => {
		expect(pickable(cats).map((c) => c.id)).not.toContain('p');
		expect(pickable(cats, 'p').map((c) => c.id)).toContain('p');
	});

	it('search ignores case and treats & as "and"', () => {
		expect(searchCategories(cats, 'FRIENDS and').map((c) => c.id)).toEqual(['f']);
		expect(searchCategories(cats, 'm').map((c) => c.id)).toEqual(['h', 'a']);
		expect(searchCategories(cats, '  ')).toHaveLength(5);
	});
});

describe('Day order', () => {
	const t = (id: string, day_order: number | null, rank: string | null = 'important') => ({
		id, day_order, rank, due_date: null, created_at: `2026-11-30T0${id.length}:00:00Z`
	});
	it('your order first, the rest by rank', () => {
		const list = [t('a', null, 'less_important'), t('b', 1), t('c', null, 'time_sensitive'), t('d', 0)];
		expect(sortDay(list).map((x) => x.id)).toEqual(['d', 'b', 'c', 'a']);
	});
	it('moving an item', () => {
		expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
		expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
		expect(moveItem(['a', 'b'], 1, 9)).toEqual(['a', 'b']);
		expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
	});
});
