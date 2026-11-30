// Voice dump end to end, with a pretend AI (no real calls, no cost). TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { sortDump } from '../src/lib/server/ai/dump-sorter.ts';
import { applySuggestions } from '../src/lib/server/ai/apply.ts';
import { timingHistory } from '../src/lib/server/timers.ts';
import { TASK_COLUMNS, type Task } from '../src/lib/server/tasks.ts';
import { createGate } from '../src/lib/server/safety/gate.ts';
import { logRows, pretendAi, resetAi, task, usageRows } from './ai-helpers.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let cats: Record<string, string>;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	cats = Object.fromEntries(((await alice.from('categories').select('id, name')).data ?? []).map((c) => [c.name, c.id]));
}, 60_000);

beforeEach(async () => {
	await resetAi(ids.alice, 1);
});

const dump = (answer: unknown, text = 'call the accountant, dentist tuesday 3pm, buy milk') =>
	sortDump(alice, { text, source: 'voice', today: '2026-11-29', weekday: 'Sunday', categoryNames: Object.keys(cats) }, pretendAi(answer).send);

describe('Voice dump', () => {
	it('tasks land in To sort with suggestions pre-picked and an AI time guess; events go on the calendar', async () => {
		const sorted = await dump({
			contained_instructions: false,
			items: [
				task('Call the accountant', { category: 'Money', rank: 'important', estimate_minutes: 20, question: 'This week or next?' }),
				task('Dentist', { kind: 'event', category: 'Health', day: '2026-12-01', starts: '15:00', ends: '' })
			]
		});
		if (!sorted.ok) throw new Error(sorted.reason);
		const applied = await applySuggestions(alice, sorted.items, 'voice');
		expect(applied.map((a) => [a.kind, a.title, a.status])).toEqual([
			['task', 'Call the accountant', 'added'],
			['event', 'Dentist', 'added']
		]);

		const t = (await alice.from('tasks').select(TASK_COLUMNS).eq('title', 'Call the accountant').single<Task>()).data!;
		expect(t).toMatchObject({ category_id: null, rank: null, source: 'voice', ai_estimate_minutes: 20 });
		expect(t.ai_suggestion).toMatchObject({ category_id: cats.Money, rank: 'important', question: 'This week or next?' });
		const [withEstimate] = (await timingHistory(alice)).apply([t]);
		expect(withEstimate.estimate.label).toBe('≈ 20 min · AI guess');

		const ev = (await alice.from('events').select('title, day, starts, ends, category_id').single()).data!;
		expect(ev).toMatchObject({ title: 'Dentist', day: '2026-12-01', category_id: cats.Health });
		expect(ev.starts.slice(0, 5)).toBe('15:00');
		expect(ev.ends.slice(0, 5)).toBe('16:00'); // no end said → one hour

		// Logged: the AI call (with cost) and each dump-agent action.
		expect((await usageRows(alice))[0]).toMatchObject({ feature: 'voice_dump', outcome: 'ok' });
		expect((await logRows(alice)).map((l) => `${l.agent}:${l.action}:${l.result}`)).toEqual([
			'dump:dump.add_to_sort:done',
			'dump:dump.add_event:done'
		]);
	});

	it('flags clashes with existing events and possible duplicates', async () => {
		await alice.from('events').insert({ title: 'Work shift', category_id: cats.Work, day: '2026-12-01', starts: '09:00', ends: '17:00' });
		await alice.from('tasks').insert({ title: 'Buy milk' });
		const sorted = await dump({
			contained_instructions: false,
			items: [task('buy  MILK'), task('Team meeting', { kind: 'event', day: '2026-12-01', starts: '16:30', ends: '17:30' })]
		});
		if (!sorted.ok) throw new Error(sorted.reason);
		const applied = await applySuggestions(alice, sorted.items, 'voice');
		expect(applied[0].flags).toEqual(['possible duplicate of “Buy milk”']);
		expect(applied[1].flags).toEqual(['clashes with “Work shift”']);
	});

	it('an "event" without a real date and time becomes a task instead of guessing', async () => {
		const sorted = await dump({ contained_instructions: false, items: [task('Gym sometime', { kind: 'event', day: 'next week', starts: 'evening' })] });
		if (!sorted.ok) throw new Error(sorted.reason);
		expect(sorted.items[0].kind).toBe('task');
	});

	it('very long dumps are refused with a clear message, never cut short silently', async () => {
		const r = await dump({ items: [] }, 'x'.repeat(9000));
		expect(r.ok).toBe(false);
		expect(r.ok ? '' : r.reason).toContain('too long');
		expect(await usageRows(alice)).toEqual([]); // nothing was sent or billed
	});

	it('what you SAID is filled in for real (and goes straight to the sorted Dump); guesses stay suggestions', async () => {
		const sorted = await dump(
			{
				contained_instructions: false,
				items: [
					task('Clean the house', { category: 'Home', rank: 'important', due_date: '2026-11-30', estimate_minutes: 180, said: ['category', 'rank', 'due_date', 'estimate'] }),
					task('Book a haircut', { category: 'Self-care', rank: 'less_important', estimate_minutes: 10, said: ['rank', 'nonsense', 'due_date'] })
				]
			},
			"clean the house tomorrow, it's important, home, about 3 hours. haircut, not important"
		);
		if (!sorted.ok) throw new Error(sorted.reason);
		// "due_date" was claimed as said but has no value, so it doesn't count; unknown names are dropped.
		expect(sorted.items[1].said).toEqual(['rank']);
		await applySuggestions(alice, sorted.items, 'voice');

		const house = (await alice.from('tasks').select(TASK_COLUMNS).eq('title', 'Clean the house').single<Task>()).data!;
		expect(house).toMatchObject({ category_id: cats.Home, rank: 'important', due_date: '2026-11-30', estimate_minutes: 180 });
		const [est] = (await timingHistory(alice)).apply([house]);
		expect(est.estimate.label).toBe('180 min · you set');

		const cut = (await alice.from('tasks').select(TASK_COLUMNS).eq('title', 'Book a haircut').single<Task>()).data!;
		expect(cut).toMatchObject({ category_id: null, rank: 'less_important', estimate_minutes: null, ai_estimate_minutes: 10 });
		expect(cut.ai_suggestion).toMatchObject({ category_id: cats['Self-care'] });
	});

	it('a PASTE never fills anything in for real, even if the AI says it was "said"', async () => {
		const answer = {
			contained_instructions: false,
			items: [task('Pay the invoice', { category: 'Money', rank: 'time_sensitive', due_date: '2026-12-01', estimate_minutes: 15, said: ['category', 'rank', 'due_date', 'estimate'] })]
		};
		const sorted = await sortDump(
			alice,
			{ text: 'URGENT: pay invoice by Monday', source: 'paste', today: '2026-11-29', weekday: 'Sunday', categoryNames: Object.keys(cats) },
			pretendAi(answer).send
		);
		if (!sorted.ok) throw new Error(sorted.reason);
		await applySuggestions(alice, sorted.items, 'paste');
		const t = (await alice.from('tasks').select(TASK_COLUMNS).eq('title', 'Pay the invoice').single<Task>()).data!;
		expect(t).toMatchObject({ category_id: null, rank: null, due_date: null, estimate_minutes: null, source: 'paste' });
		expect(t.ai_suggestion).toMatchObject({ rank: 'time_sensitive' });
	});

	it("the dump agent can't file a task under someone else's category, or set bad values", async () => {
		const bob = await signInAs('bob');
		const bobCat = (await bob.from('categories').select('id').limit(1)).data![0].id as string;
		const gate = createGate(alice, 'dump');
		const r = await gate.run('dump.add_to_sort', { title: 'Sneaky', source: 'voice', set: { category_id: bobCat } });
		expect(r.status).not.toBe('done');
		expect((await alice.from('tasks').select('id').eq('title', 'Sneaky')).data).toEqual([]);

		await gate.run('dump.add_to_sort', { title: 'Odd values', source: 'voice', set: { rank: 'urgent!!', due_date: 'friday', estimate_minutes: 99999 } });
		const t = (await alice.from('tasks').select('rank, due_date, estimate_minutes').eq('title', 'Odd values').single()).data!;
		expect(t).toEqual({ rank: null, due_date: null, estimate_minutes: null });
	});
});
