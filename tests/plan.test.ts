// Slice 3c: events, day plans, planning onto days, leftovers, confirm.
// Runs against the TEST project only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import * as plan from '../src/lib/server/plan.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let aliceCats: Record<string, string>;
let today: string;
let tomorrow: string;

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	aliceCats = Object.fromEntries(((await alice.from('categories').select('id, name')).data ?? []).map((c) => [c.name, c.id]));
	({ today, tomorrow } = await plan.todayAndTomorrow(alice));
}, 60_000);

beforeEach(async () => {
	const admin = adminClient();
	for (const id of Object.values(ids)) {
		await admin.from('events').delete().eq('user_id', id);
		await admin.from('day_plans').delete().eq('user_id', id);
		await admin.from('tasks').delete().eq('user_id', id);
		await admin.from('profiles').update({ usual_wake: '07:00', usual_sleep: '22:00' }).eq('id', id);
	}
});

const event = (extra: Record<string, unknown> = {}) => ({
	title: 'Dentist', category_id: aliceCats.Health, day: today, starts: '14:00', ends: '15:00', ...extra
});
async function addTask(title: string, extra: Record<string, unknown> = {}) {
	const { data, error } = await alice.from('tasks').insert({ title, rank: 'important', category_id: aliceCats.Admin, ...extra }).select('id').single();
	if (error) throw error;
	return data.id as string;
}
const row = async (id: string) => (await adminClient().from('tasks').select('*').eq('id', id).single()).data;

describe('Events', () => {
	it('add, then they show on their day', async () => {
		expect((await plan.addEvent(alice, event())).ok).toBe(true);
		const list = await plan.eventsOn(alice, today);
		expect(list.map((e) => [e.title, e.starts.slice(0, 5), e.ends.slice(0, 5)])).toEqual([['Dentist', '14:00', '15:00']]);
	});

	it('the end must be after the start (app and database)', async () => {
		expect((await plan.addEvent(alice, event({ ends: '13:00' }))).ok).toBe(false);
		const direct = await alice.from('events').insert(event({ ends: '13:00' }));
		expect(direct.error).not.toBeNull();
	});

	it('delete hides it; undo brings it back', async () => {
		await plan.addEvent(alice, event());
		const [e] = await plan.eventsOn(alice, today);
		expect(await plan.removeEvent(alice, e.id)).toMatchObject({ ok: true, undo: { kind: 'event', id: e.id } });
		expect(await plan.eventsOn(alice, today)).toEqual([]);
		await plan.undoRemoveEvent(alice, e.id);
		expect(await plan.eventsOn(alice, today)).toHaveLength(1);
	});
});

describe('Events and day plans are walled off between people', () => {
	it("Bob can't see, edit or delete Alice's events", async () => {
		await plan.addEvent(alice, event());
		const [e] = await plan.eventsOn(alice, today);
		expect(await plan.eventsOn(bob, today)).toEqual([]);
		expect((await plan.updateEvent(bob, e.id, event({ title: 'hacked' }))).ok).toBe(false);
		expect((await plan.removeEvent(bob, e.id)).ok).toBe(false);
		expect((await plan.eventsOn(alice, today))[0].title).toBe('Dentist');
	});

	it("Bob can't file an event under Alice's category", async () => {
		const r = await bob.from('events').insert(event());
		expect(r.error).not.toBeNull();
	});

	it("Bob can't see or change Alice's awake hours or confirmation", async () => {
		await plan.setAwake(alice, today, '09:00', '23:00', false);
		await plan.confirmDay(alice, today);
		expect((await bob.from('day_plans').select('day').eq('user_id', ids.alice)).data).toEqual([]);
		await bob.from('day_plans').update({ wake: '05:00', sleep: '06:00' }).eq('user_id', ids.alice);
		const info = await plan.dayInfo(alice, today);
		expect(info).toMatchObject({ wake: '09:00', sleep: '23:00', changed: true });
		expect(info.confirmedAt).not.toBeNull();
	});
});

describe('Awake hours', () => {
	it('start at 7am–10pm', async () => {
		expect(await plan.dayInfo(alice, today)).toMatchObject({ wake: '07:00', sleep: '22:00', changed: false });
	});

	it("changing one day doesn't change other days", async () => {
		await plan.setAwake(alice, today, '10:00', '22:00', false);
		expect((await plan.dayInfo(alice, today)).wake).toBe('10:00');
		expect((await plan.dayInfo(alice, tomorrow)).wake).toBe('07:00');
	});

	it('"make this my usual" changes every day', async () => {
		await plan.setAwake(alice, today, '06:30', '21:30', true);
		expect(await plan.dayInfo(alice, tomorrow)).toMatchObject({ wake: '06:30', sleep: '21:30', changed: false });
	});

	it('back to usual, and bedtime must be after waking', async () => {
		await plan.setAwake(alice, today, '10:00', '22:00', false);
		await plan.resetAwake(alice, today);
		expect((await plan.dayInfo(alice, today)).changed).toBe(false);
		expect((await plan.setAwake(alice, today, '22:00', '07:00', false)).ok).toBe(false);
	});
});

describe('Planning onto days', () => {
	it('the arrow puts a task on tomorrow (or today)', async () => {
		const id = await addTask('x');
		await tasks.planOn(alice, id, 'tomorrow');
		expect((await row(id))?.planned_for).toBe(tomorrow);
		await tasks.planOn(alice, id, 'today');
		expect((await row(id))?.planned_for).toBe(today);
		expect((await tasks.planOn(alice, id, 'next-year')).ok).toBe(false);
	});

	it('one frog and one little frog per day; never both on one task', async () => {
		const a = await addTask('a', { planned_for: tomorrow });
		const b = await addTask('b', { planned_for: tomorrow });
		await tasks.crownFrog(alice, a);
		await tasks.crownLittleFrog(alice, b);
		expect(await row(a)).toMatchObject({ is_frog: true, is_little_frog: false });
		expect(await row(b)).toMatchObject({ is_frog: false, is_little_frog: true });
		// Making the frog the little frog takes its big crown away.
		await tasks.crownLittleFrog(alice, a);
		expect(await row(a)).toMatchObject({ is_frog: false, is_little_frog: true });
		expect((await row(b))?.is_little_frog).toBe(false);
	});

	it('"Back to Dump" removes the day and any crown', async () => {
		const a = await addTask('a', { planned_for: tomorrow });
		await tasks.crownFrog(alice, a);
		await tasks.takeOffToday(alice, a);
		expect(await row(a)).toMatchObject({ planned_for: null, is_frog: false });
	});

	it('moving a crowned task to another day takes the crown off', async () => {
		const a = await addTask('a', { planned_for: today });
		await tasks.crownFrog(alice, a);
		await tasks.planOn(alice, a, 'tomorrow');
		expect(await row(a)).toMatchObject({ planned_for: tomorrow, is_frog: false });
	});

	it('time needed (estimate) can be set and cleared', async () => {
		const a = await addTask('a');
		await tasks.updateTask(alice, a, { estimate_minutes: '45' });
		expect((await row(a))?.estimate_minutes).toBe(45);
		await tasks.updateTask(alice, a, { estimate_minutes: '' });
		expect((await row(a))?.estimate_minutes).toBeNull();
		expect((await tasks.updateTask(alice, a, { estimate_minutes: '0' })).ok).toBe(false);
	});
});

describe('Nightly review', () => {
	it('bump up and reduce change the rank, within limits', async () => {
		const a = await addTask('a', { planned_for: today, rank: 'important' });
		await tasks.shiftRank(alice, a, 'up');
		expect((await row(a))?.rank).toBe('time_sensitive');
		await tasks.shiftRank(alice, a, 'up');
		expect((await row(a))?.rank).toBe('time_sensitive');
		await tasks.shiftRank(alice, a, 'down');
		await tasks.shiftRank(alice, a, 'down');
		await tasks.shiftRank(alice, a, 'down');
		expect((await row(a))?.rank).toBe('less_important');
	});

	it('"Tomorrow" moves a leftover straight onto tomorrow', async () => {
		const a = await addTask('a', { planned_for: today });
		await tasks.planOn(alice, a, 'tomorrow');
		expect((await row(a))?.planned_for).toBe(tomorrow);
	});

	it('confirm marks the day once; only today or tomorrow', async () => {
		expect((await plan.confirmDay(alice, tomorrow)).ok).toBe(true);
		const first = (await plan.dayInfo(alice, tomorrow)).confirmedAt;
		expect(first).not.toBeNull();
		expect((await plan.confirmDay(alice, tomorrow)).message).toBe('Already confirmed.');
		expect((await plan.dayInfo(alice, tomorrow)).confirmedAt).toBe(first);
		expect((await plan.confirmDay(alice, '2030-01-01')).ok).toBe(false);
	});
});
