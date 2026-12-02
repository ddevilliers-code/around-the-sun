// Batch H-0 (Dave, 3 Dec 2026): Workouts. Made-up workouts and habits for Test Alice and
// Test Bob, TEST project only. The database tests need 0021 run there.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { addDays } from '../src/lib/recurrence.ts';
import { countByType, weekLine } from '../src/lib/workouts.ts';
import * as workouts from '../src/lib/server/workouts.ts';
import { todayFor } from '../src/lib/server/tasks.ts';

describe('Workout logic', () => {
	it('counts the week by type and writes the week line', () => {
		const c = countByType(
			[
				{ type: 'strength', day: '2026-12-01' },
				{ type: 'strength', day: '2026-12-02' },
				{ type: 'cardio', day: '2026-12-03' },
				{ type: 'strength', day: '2026-11-24' }, // last week
				{ type: 'dance', day: '2026-12-02' }
			],
			'2026-11-30',
			'2026-12-06'
		);
		expect(c).toMatchObject({ strength: 2, cardio: 1, mobility: 0 });
		expect(weekLine(c, [{ type: 'cardio', per_week: 2 }, { type: 'strength', per_week: 3 }])).toBe('Strength 2 of 3 · Cardio 1 of 2');
		expect(weekLine(c, [])).toBe('');
	});
});

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;
let habit: string;

async function clearWorkouts() {
	const admin = adminClient();
	for (const t of ['workouts', 'workout_targets']) await admin.from(t).delete().in('user_id', [ids.alice, ids.bob]);
	await admin.from('habits').delete().eq('user_id', ids.alice).eq('name', 'H0 test workout');
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	today = await todayFor(alice);
}, 60_000);
beforeEach(async () => {
	await clearWorkouts();
	const cat = (await adminClient().from('categories').select('id').eq('user_id', ids.alice).limit(1).single()).data!.id;
	habit = (await adminClient().from('habits').insert({ user_id: ids.alice, name: 'H0 test workout', category_id: cat, routine: 'morning' }).select('id').single()).data!.id;
});
afterAll(clearWorkouts);

const ticks = async () => ((await adminClient().from('habit_ticks').select('day, rating').eq('habit_id', habit)).data ?? []) as { day: string; rating: number }[];

describe('Workouts', () => {
	it('logging a workout ticks the linked habit for that day, once', async () => {
		expect(await workouts.saveTarget(alice, form({ type: 'strength', per_week: '3', habit_id: habit }))).toMatchObject({ ok: true });
		expect(await workouts.saveTarget(alice, form({ type: 'strength', per_week: '4', habit_id: habit }))).toMatchObject({ ok: true }); // changes, no double
		expect((await alice.from('workout_targets').select('type, per_week, habit_id')).data).toEqual([{ type: 'strength', per_week: 4, habit_id: habit }]);

		const yesterday = addDays(today, -1);
		expect(await workouts.logWorkout(alice, form({ type: 'strength', minutes: '60', note: 'Legs', day: yesterday }))).toMatchObject({ ok: true, message: expect.stringMatching(/habit ticked/) });
		expect(await workouts.logWorkout(alice, form({ type: 'strength', minutes: '30', day: yesterday }))).toMatchObject({ ok: true });
		expect(await ticks()).toEqual([{ day: yesterday, rating: 3 }]);

		// No target for cardio: logged, nothing ticked.
		expect(await workouts.logWorkout(alice, form({ type: 'cardio' }))).toMatchObject({ ok: true });
		expect(await ticks()).toHaveLength(1);

		// Removing a workout leaves the tick (untick it on the habit itself).
		const one = (await alice.from('workouts').select('id').eq('type', 'cardio').single()).data!.id;
		expect(await workouts.removeWorkout(alice, form({ id: one }))).toMatchObject({ ok: true });
		expect(await ticks()).toHaveLength(1);
	});

	it('refuses bad input: future days, unknown types, silly minutes, silly targets', async () => {
		expect(await workouts.logWorkout(alice, form({ type: 'strength', day: addDays(today, 1) }))).toMatchObject({ ok: false });
		expect(await workouts.logWorkout(alice, form({ type: 'yoga-ish' }))).toMatchObject({ ok: false });
		expect(await workouts.logWorkout(alice, form({ type: 'cardio', minutes: '0' }))).toMatchObject({ ok: false });
		expect(await workouts.saveTarget(alice, form({ type: 'cardio', per_week: '20' }))).toMatchObject({ ok: false });
		expect(await workouts.saveTarget(alice, form({ type: 'cardio', per_week: '' }))).toMatchObject({ ok: true }); // blank = no target
	});

	it("Guardrail 7: Bob can't see Alice's workouts or link a target to her habit", async () => {
		await workouts.saveTarget(alice, form({ type: 'strength', per_week: '3', habit_id: habit }));
		await workouts.logWorkout(alice, form({ type: 'strength' }));
		expect((await bob.from('workouts').select('*')).data).toEqual([]);
		expect((await bob.from('workout_targets').select('*')).data).toEqual([]);
		expect(await workouts.saveTarget(bob, form({ type: 'strength', per_week: '3', habit_id: habit }))).toMatchObject({ ok: false });
		const w = (await alice.from('workouts').select('id').single()).data!.id;
		expect(await workouts.removeWorkout(bob, form({ id: w }))).toMatchObject({ ok: false });
	});
});
