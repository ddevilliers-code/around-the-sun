// Weekly review and nightly check-in. Pure maths first, then the database (TEST project only).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { balance, findDuplicates, findHabitPatterns, reviewWeek } from '../src/lib/review.ts';
import * as review from '../src/lib/server/review.ts';
import { todayFor } from '../src/lib/server/tasks.ts';

describe('Review maths', () => {
	it('the week reviewed: this week, or last week on a Monday', () => {
		expect(reviewWeek('2026-11-29')).toEqual({ start: '2026-11-23', end: '2026-11-29' }); // Sunday
		expect(reviewWeek('2026-11-30')).toEqual({ start: '2026-11-23', end: '2026-11-29' }); // Monday → last week
	});

	it('balance counts only what was actually logged (no invented figures)', () => {
		const rows = balance({
			categories: [{ id: 'h', name: 'Health' }, { id: 'w', name: 'Work' }],
			doneTasks: [{ category_id: 'h' }, { category_id: 'w' }, { category_id: 'w' }],
			habitTicks: [{ category_id: 'h' }],
			timed: [{ category_id: 'h', minutes: 25.4 }, { category_id: 'h', minutes: 10 }, { category_id: null, minutes: 99 }],
			ratings: [{ category_id: 'w', rating: 2 }]
		});
		expect(rows).toEqual([
			{ category_id: 'h', name: 'Health', minutes: 35, completed: 2, rating: null, used: true },
			{ category_id: 'w', name: 'Work', minutes: 0, completed: 2, rating: 2, used: true }
		]);
	});

	it('hidden categories are left out of the balance unless used or rated that week (batch L-0)', () => {
		const rows = balance({
			categories: [{ id: 'h', name: 'Health' }, { id: 'p', name: 'Pets', hidden: true }, { id: 't', name: 'Travel', hidden: true }, { id: 'c', name: 'Car', hidden: true }],
			doneTasks: [{ category_id: 't' }],
			habitTicks: [],
			timed: [],
			ratings: [{ category_id: 'c', rating: 3 }]
		});
		expect(rows.map((r) => [r.name, r.used])).toEqual([['Health', false], ['Travel', true], ['Car', false]]);
	});

	it('duplicates: same words ignoring capitals and spaces; dismissed ones stay quiet', () => {
		const open = [{ id: '1', title: 'Buy milk' }, { id: '2', title: 'buy  MILK' }, { id: '3', title: 'Call Sam' }];
		expect(findDuplicates(open)).toEqual([{ key: 'buy milk', items: [open[0], open[1]] }]);
		expect(findDuplicates(open, ['buy milk'])).toEqual([]);
	});

	it('habit patterns: done by hand 3+ times, not already repeating or a habit', () => {
		const done = [
			...Array(3).fill({ title: 'Water plants', repeat_kind: null }),
			...Array(4).fill({ title: 'Pay rent', repeat_kind: 'monthly' }),
			...Array(3).fill({ title: 'Stretch', repeat_kind: null }),
			...Array(2).fill({ title: 'Call mum', repeat_kind: null })
		];
		expect(findHabitPatterns(done, ['Stretch'])).toEqual([{ key: 'water plants', title: 'Water plants', times: 3 }]);
		expect(findHabitPatterns(done, ['Stretch'], ['water plants'])).toEqual([]);
	});
});

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

beforeEach(async () => {
	for (const t of ['checkins', 'balance_ratings', 'weekly_reviews', 'suggestion_dismissals', 'habits']) {
		await adminClient().from(t).delete().in('user_id', [ids.alice, ids.bob]);
	}
	await adminClient().from('tasks').delete().in('user_id', [ids.alice, ids.bob]);
});

describe('Nightly check-in', () => {
	it('saves once a day; saving again updates it', async () => {
		expect((await review.saveCheckin(alice, { mood: '4', energy: '3', sleep_hours: '7.5', sleep_quality: '4' })).ok).toBe(true);
		await review.saveCheckin(alice, { mood: '5', energy: '3', sleep_hours: '8', sleep_quality: '4' });
		const rows = (await alice.from('checkins').select('day, mood, sleep_hours')).data!;
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ day: await todayFor(alice), mood: 5 });
		expect(Number(rows[0].sleep_hours)).toBe(8);
	});

	it('nonsense is refused', async () => {
		expect((await review.saveCheckin(alice, { sleep_hours: '30' })).ok).toBe(false);
		expect((await alice.from('checkins').insert({ day: '2026-01-01', mood: 9 })).error).not.toBeNull();
	});
});

describe('Weekly review', () => {
	it('gut-feel ratings and the week finish save; Bob sees none of it', async () => {
		const cats = (await alice.from('categories').select('id').limit(2)).data!;
		const week = reviewWeek(await todayFor(alice)).start;
		expect((await review.saveBalance(alice, week, { [cats[0].id]: '4', [cats[1].id]: '2' })).ok).toBe(true);
		expect((await review.finishWeek(alice, week, { weight_kg: '82.5', note: 'Good week' })).ok).toBe(true);
		const data = await review.loadWeeklyReview(alice);
		expect(data.balance.find((b) => b.category_id === cats[0].id)?.rating).toBe(4);
		expect(Number(data.review?.weight_kg)).toBe(82.5);
		expect((await bob.from('balance_ratings').select('rating').eq('user_id', ids.alice)).data).toEqual([]);
		expect((await bob.from('weekly_reviews').select('note').eq('user_id', ids.alice)).data).toEqual([]);
	});

	it("Bob can't rate under Alice's categories", async () => {
		const cat = (await alice.from('categories').select('id').limit(1)).data![0];
		const week = reviewWeek(await todayFor(bob)).start;
		await review.saveBalance(bob, week, { [cat.id]: '5' });
		expect((await adminClient().from('balance_ratings').select('rating').eq('category_id', cat.id).eq('user_id', ids.bob)).data).toEqual([]);
	});

	it('a habit is only made from a pattern when you say yes; "no thanks" sticks', async () => {
		expect((await review.habitFromPattern(alice, 'Water plants')).ok).toBe(true);
		expect((await alice.from('habits').select('name')).data).toEqual([{ name: 'Water plants' }]);
		expect((await review.dismissSuggestion(alice, 'habit_pattern', 'call mum')).ok).toBe(true);
		expect((await review.dismissSuggestion(alice, 'habit_pattern', 'call mum')).ok).toBe(true); // twice is fine
		expect((await review.dismissSuggestion(alice, 'delete_everything', 'x')).ok).toBe(false);
	});

	it('possible duplicates show up in the review', async () => {
		await alice.from('tasks').insert([{ title: 'Buy milk' }, { title: 'buy milk' }]);
		const data = await review.loadWeeklyReview(alice);
		expect(data.duplicates).toHaveLength(1);
		expect(data.duplicates[0].items).toHaveLength(2);
	});
});
