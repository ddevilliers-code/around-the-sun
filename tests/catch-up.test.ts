// Batch L-1 "big catch-up" (7 Dec 2026): the plain rules (meal grades, water, the scroll
// guard, focus helpers, monthly check, download, part-payments, meal plan) and the saves
// as Test Alice, with Bob kept out of every new table. TEST project only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { pretendAi, resetAi, usageRows } from './ai-helpers.ts';
import { GRADES, foodSummary, gradeCounts, gradeOf, missingIngredients, planDays, scoreLabel, waterLine, clampGlasses, WATER_GUIDE } from '../src/lib/food.ts';
import { HOLD_MS, JUMP_PX, holdBack } from '../src/lib/scroll-hold.ts';
import { askStillWant, dumpShelf, energyFirst, energyToday, headsUp, STILL_WANT_DAYS } from '../src/lib/focus-helpers.ts';
import { isMonthlyCheckWeek, monthlyCheck } from '../src/lib/review.ts';
import { EXPORT_AREAS, exportArea, rowsToCsv } from '../src/lib/export.ts';
import { owingCents, payidLine } from '../src/lib/invoices.ts';
import { addDays } from '../src/lib/recurrence.ts';
import { validateSteps, stepsAsItems, breakDown } from '../src/lib/server/ai/break-down.ts';
import * as food from '../src/lib/server/food.ts';
import * as inv from '../src/lib/server/invoices.ts';
import * as tasks from '../src/lib/server/tasks.ts';
import { loadTracker } from '../src/lib/server/load.ts';
import { actions as settings } from '../src/routes/(app)/settings/+page.server.ts';
import { GET as exportData } from '../src/routes/(app)/settings/export/+server.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;

const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
	({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/x', { method: 'POST', body }), cookies: { set() {} } }) as never;
const message = (r: unknown) => (r as { message?: string; data?: { message?: string } }).message ?? (r as { data?: { message?: string } }).data?.message;

async function clearAlice() {
	const admin = adminClient();
	for (const t of ['water_days', 'meal_plan', 'shopping_items', 'pantry_items', 'recipes', 'invoice_lines', 'invoices', 'clients', 'business_profiles'])
		await admin.from(t).delete().in('user_id', [ids.alice, ids.bob]);
	await admin.from('tasks').delete().eq('user_id', ids.alice).like('title', 'L1 %');
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	today = await tasks.todayFor(alice);
	await clearAlice();
}, 60_000);

afterAll(async () => {
	await clearAlice();
	await adminClient().from('profiles').update({ water_goal: 8 }).eq('id', ids.alice);
});

// ---- plain rules -------------------------------------------------------------------

describe('Four meal grades', () => {
	it('each quarter of the slider has its name; taps land in the middle', () => {
		expect([0, 24, 25, 49, 50, 74, 75, 100].map(scoreLabel)).toEqual(['Junk food', 'Junk food', 'Not healthy', 'Not healthy', 'Healthy', 'Healthy', 'Very healthy', 'Very healthy']);
		for (const g of GRADES) expect(gradeOf(g.tap).value).toBe(g.value);
		expect(GRADES.map((g) => g.tap)).toEqual([12, 37, 62, 87]);
		expect(gradeCounts([10, 30, 60, 80, 90])).toEqual({ junk: 1, unhealthy: 1, healthy: 1, very: 2 });
	});

	it('the nightly review line counts grades and water', () => {
		expect(foodSummary([80, 60], 5, 8)).toBe('2 of 3 meals logged: 1 very healthy, 1 healthy · water 5 of 8 glasses (3 to go)');
		expect(foodSummary([], 8, 8)).toBe('No meals logged yet · water 8 of 8 glasses ✓');
		expect(waterLine(1, 1)).toBe('1 of 1 glass ✓');
		expect([clampGlasses(-3), clampGlasses(99)]).toEqual([0, 40]);
		// The official figure has its source and the date it was checked.
		expect(WATER_GUIDE.url).toMatch(/^https:\/\/www\.eatforhealth\.gov\.au\//);
		expect(WATER_GUIDE.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});
});

describe('No jumping to the top after a press', () => {
	const hold = { y: 800, at: 1000, path: '/plan' };
	it('puts the page back after a jump up, soon after a press, before you touch it', () => {
		expect(holdBack(hold, 1000 + 500, 0, '/plan', false)).toBe(800);
		expect(holdBack(hold, 1000 + 500, 800 - JUMP_PX + 1, '/plan', false)).toBeNull(); // a small move
	});
	it('leaves it alone if you scrolled, it was later, or you went to another page', () => {
		expect(holdBack(hold, 1500, 0, '/plan', true)).toBeNull();
		expect(holdBack(hold, 1000 + HOLD_MS + 1, 0, '/plan', false)).toBeNull();
		expect(holdBack(hold, 1500, 0, '/today', false)).toBeNull();
		expect(holdBack(null, 1500, 0, '/plan', false)).toBeNull();
	});
});

describe('Focus helpers', () => {
	it('energy: low/high from the check-in; matching tasks first, order kept', () => {
		expect([1, 2, 3, 4, 5, null].map(energyToday)).toEqual(['low', 'low', null, 'high', 'high', null]);
		const list = [{ id: 'a', energy: 'high' }, { id: 'b', energy: null }, { id: 'c', energy: 'low' }, { id: 'd', energy: 'low' }];
		expect(energyFirst(list, 'low').map((t) => t.id)).toEqual(['c', 'd', 'a', 'b']);
		expect(energyFirst(list, null)).toBe(list);
	});

	it('"Still want this?" after 60 untouched days, undated items only; Keep resets it', () => {
		const old = { created_at: `${addDays(today, -STILL_WANT_DAYS)}T09:00:00Z`, due_date: null, planned_for: null };
		expect(askStillWant(old, today)).toBe(true);
		expect(askStillWant({ ...old, created_at: `${addDays(today, -59)}T09:00:00Z` }, today)).toBe(false);
		expect(askStillWant({ ...old, kept_at: `${today}T01:00:00Z` }, today)).toBe(false);
		expect(askStillWant({ ...old, due_date: today }, today)).toBe(false);
		expect(askStillWant({ ...old, someday: true }, today)).toBe(false);
		expect(askStillWant({ ...old, waiting_on: 'Jo' }, today)).toBe(false);
		expect(askStillWant({ ...old, repeat_kind: 'weekly' }, today)).toBe(false);
	});

	it('shelves: waiting, someday, or the Dump', () => {
		expect(dumpShelf({ waiting_on: 'Jo', someday: true })).toBe('waiting');
		expect(dumpShelf({ someday: true })).toBe('someday');
		expect(dumpShelf({})).toBe('dump');
	});

	it('heads-up shows a repeat N days before it is due, not after, not when parked', () => {
		const t = { due_date: addDays(today, 5), show_early_days: 5, planned_for: null };
		expect(headsUp(t, today)).toBe(true);
		expect(headsUp({ ...t, due_date: addDays(today, 6) }, today)).toBe(false);
		expect(headsUp({ ...t, due_date: addDays(today, -1) }, today)).toBe(false);
		expect(headsUp({ ...t, show_early_days: 0 }, today)).toBe(false);
		expect(headsUp({ ...t, planned_for: today }, today)).toBe(false);
		expect(headsUp({ ...t, someday: true }, today)).toBe(false);
	});
});

describe('Break it down (rules)', () => {
	it('keeps short, different steps, at most 6', () => {
		expect(validateSteps({ steps: ['Find the form', 'find the form', '', 'x'.repeat(200), 'a', 'b', 'c', 'd', 'e'] })).toEqual(['Find the form', 'x'.repeat(80), 'a', 'b', 'c', 'd']);
		expect(validateSteps('nonsense')).toEqual([]);
		const items = stepsAsItems(['Call the clinic', '', 'Book the scan']);
		expect(items.map((i) => [i.kind, i.title, i.due_date, i.category])).toEqual([['task', 'Call the clinic', null, null], ['task', 'Book the scan', null, null]]);
	});
});

describe('Monthly check, download, invoices, meal plan (rules)', () => {
	it('shows in the first review week of the month, from live figures', () => {
		expect(isMonthlyCheckWeek('2027-01-03')).toBe(true);
		expect(monthlyCheck({ spentUsd: 0.0007, capUsd: 5, readable: true, lastBackupOk: null, google: null }).ai).toContain('under US$0.01 of your US$5.00');
		expect(isMonthlyCheckWeek('2027-01-07')).toBe(true);
		expect(isMonthlyCheckWeek('2027-01-10')).toBe(false);
		const m = monthlyCheck({ spentUsd: 1.234, capUsd: 13, readable: true, lastBackupOk: '2026-12-06T16:00:00Z', google: null });
		expect(m).toMatchObject({ ai: expect.stringContaining('US$1.23 of your US$13.00'), backup: expect.stringContaining('2026-12-06 16:00'), accounts: 'Connected accounts: none.' });
		expect(monthlyCheck({ spentUsd: 0, capUsd: 0, readable: false, lastBackupOk: null, google: { approved: true, lastError: 'expired' } })).toMatchObject({
			ai: expect.stringMatching(/couldn’t read/),
			backup: expect.stringMatching(/No checked backup/),
			accounts: expect.stringContaining('problem: expired')
		});
	});

	it('download: fixed list of areas, no account id, formulas made harmless', () => {
		expect(exportArea('tasks')?.table).toBe('tasks');
		expect(exportArea('profiles')).toBeNull();
		expect(exportArea('ai_usage')).toBeNull();
		expect(EXPORT_AREAS.every((a) => !['profiles', 'connections', 'safety_settings'].includes(a.table))).toBe(true);
		expect(rowsToCsv([{ user_id: 'u1', title: '=HYPERLINK("x")', done: true, tags: ['a'] }])).toBe('title,done,tags\r\n"\'=HYPERLINK(""x"")",yes,"[""a""]"\r\n');
		expect(rowsToCsv([])).toBe('(nothing here yet)\r\n');
	});

	it('invoices: still owing, and the PayID line with the number as reference', () => {
		expect(owingCents(10000, [{ amount_cents: 4000 }])).toBe(6000);
		expect(owingCents(10000, [{ amount_cents: 12000 }])).toBe(0);
		expect(payidLine(' 0400 000 000 ', 'INV-0007')).toBe('PayID: 0400 000 000 · Reference: INV-0007');
		expect(payidLine('', 'INV-0007')).toBe('');
	});

	it('meal plan: 7 days from today; shopping skips what you have', () => {
		const days = planDays('2026-12-30', addDays);
		expect(days).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05']);
		const need = missingIngredients([{ name: 'Rice' }, { name: 'Milk' }, { name: 'eggs' }, { name: 'Oil' }, { name: 'rice ' }], ['Milk'], [{ name: 'Eggs', level: 'plenty' }, { name: 'Oil', level: 'low' }]);
		expect(need.map((n) => n.name)).toEqual(['Rice', 'Oil']);
	});
});

// ---- saves as Test Alice; Bob kept out ----------------------------------------------

describe('Water (Test Alice)', () => {
	it('adds and takes away glasses for today; the goal saves from Settings', async () => {
		expect(await food.changeWater(alice, form({ step: '1' }))).toMatchObject({ ok: true, message: 'Water: 1 glass.' });
		await food.changeWater(alice, form({ step: '1' }));
		await food.changeWater(alice, form({ step: '-1' }));
		expect(await food.changeWater(alice, form({ step: '5' }))).toMatchObject({ ok: false });
		expect(message(await settings.water(ev(alice, 'alice', form({ water_goal: '10' }))))).toBe('Water goal: 10 glasses a day.');
		expect(message(await settings.water(ev(alice, 'alice', form({ water_goal: '99' }))))).toBe('Pick 1 to 30 glasses.');
		expect(await food.loadWater(alice, today)).toEqual({ glasses: 1, goal: 10 });
	});

	it("Bob can't see or change Alice's water", async () => {
		expect((await bob.from('water_days').select('glasses').eq('user_id', ids.alice)).data ?? []).toEqual([]);
		expect((await bob.from('water_days').update({ glasses: 30 }).eq('user_id', ids.alice).select()).data ?? []).toEqual([]);
		expect((await bob.from('water_days').insert({ user_id: ids.alice, day: today, glasses: 3 })).error).not.toBeNull();
		expect((await food.loadWater(alice, today)).glasses).toBe(1);
	});
});

describe('Task helpers (Test Alice)', () => {
	const add = async (row: Record<string, unknown>) => {
		const { data, error } = await alice.from('tasks').insert(row).select('id').single();
		if (error) throw new Error(error.message);
		return data.id as string;
	};
	const get = async (id: string) => (await alice.from('tasks').select('*').eq('id', id).single()).data as Record<string, unknown>;

	it('energy, waiting on someone and show-early save; waiting takes it off today', async () => {
		const id = await add({ title: 'L1 call the plumber', planned_for: today });
		expect(await tasks.updateTask(alice, id, { energy: 'low', waiting_on: '  Jo  ', show_early_days: '5' })).toMatchObject({ ok: true });
		expect(await get(id)).toMatchObject({ energy: 'low', waiting_on: 'Jo', show_early_days: 5, planned_for: null });
		expect(await tasks.updateTask(alice, id, { energy: 'medium' })).toMatchObject({ ok: false });
		expect(await tasks.updateTask(alice, id, { show_early_days: '61' })).toMatchObject({ ok: false });
		expect(await tasks.stopWaiting(alice, id)).toMatchObject({ ok: true });
		expect((await get(id)).waiting_on).toBe('');
	});

	it('Someday parks it (undoable); back to the Dump counts as Keep', async () => {
		const id = await add({ title: 'L1 learn piano', planned_for: today });
		expect(await tasks.setSomeday(alice, id, true)).toMatchObject({ ok: true, undo: { kind: 'someday', id } });
		expect(await get(id)).toMatchObject({ someday: true, planned_for: null });
		expect(await tasks.undo(alice, 'someday', id)).toMatchObject({ ok: true });
		expect((await get(id)).someday).toBe(false);
		await tasks.setSomeday(alice, id, true);
		expect(await tasks.setSomeday(alice, id, false)).toMatchObject({ ok: true });
		const t = await get(id);
		expect(t.someday).toBe(false);
		expect(t.kept_at).not.toBeNull();
		expect(await tasks.keepTask(alice, id)).toMatchObject({ ok: true, message: 'Kept.' });
	});

	it('ticking a repeat copies its energy tag and heads-up onto the next one', async () => {
		const id = await add({ title: 'L1 fill script', repeat_kind: 'weekly', repeat_anchor: today, due_date: today, energy: 'high', show_early_days: 5 });
		expect(await tasks.tick(alice, id)).toMatchObject({ ok: true });
		const next = (await alice.from('tasks').select('energy, show_early_days, due_date').eq('title', 'L1 fill script').is('done_at', null)).data ?? [];
		expect(next).toEqual([{ energy: 'high', show_early_days: 5, due_date: addDays(today, 7) }]);
	});

	it("Bob can't change Alice's task helpers", async () => {
		const id = await add({ title: 'L1 private' });
		expect(await tasks.setSomeday(bob, id, true)).toMatchObject({ ok: false });
		expect(await tasks.updateTask(bob, id, { waiting_on: 'Bob' })).toMatchObject({ ok: false });
		expect(await get(id)).toMatchObject({ someday: false, waiting_on: '' });
	});
});

describe('Break it down (pretend AI, Test Alice)', () => {
	it('suggests steps, logs the cost as break_down, adds nothing by itself', async () => {
		await resetAi(ids.alice, 5);
		const ai = pretendAi({ steps: ['Find last year’s summary', 'List this year’s income', 'Book a time with the accountant'] });
		const r = await breakDown(alice, 'L1 do my taxes', ai.send);
		expect(r).toMatchObject({ ok: true, steps: ['Find last year’s summary', 'List this year’s income', 'Book a time with the accountant'] });
		expect(ai.calls[0].user).toContain('<task>L1 do my taxes</task>');
		expect((await usageRows(alice)).map((u) => u.feature)).toEqual(['break_down']);
		expect((await alice.from('tasks').select('id')).data ?? []).toEqual([]);
		// Too few steps is refused rather than padded.
		expect(await breakDown(alice, 'L1 x', pretendAi({ steps: ['One'] }).send)).toMatchObject({ ok: false });
	});

	it('stops when AI is paused', async () => {
		await adminClient().from('safety_settings').upsert({ user_id: ids.alice, ai_paused: true });
		const ai = pretendAi({ steps: ['a', 'b', 'c'] });
		expect(await breakDown(alice, 'L1 paused', ai.send)).toMatchObject({ ok: false, blocked: true });
		expect(ai.calls).toHaveLength(0);
		await adminClient().from('safety_settings').upsert({ user_id: ids.alice, ai_paused: false });
	});
});

describe('Download my data', () => {
	it('gives only your own rows, for listed areas only', async () => {
		await food.changeWater(alice, form({ step: '1' }));
		const call = (who: TestUser, db: SupabaseClient, area: string) =>
			exportData({ locals: { supabase: db, user: { id: ids[who] } }, url: new URL(`http://localhost/settings/export?area=${area}`) } as never);
		const mine = await call('alice', alice, 'water');
		expect(mine.headers.get('content-disposition')).toMatch(/around-the-sun-water-\d{4}-\d{2}-\d{2}\.csv/);
		const text = await mine.text();
		expect(text.split('\r\n')[0]).toBe('day,glasses,updated_at');
		expect(text).not.toContain(ids.alice);
		expect(await (await call('bob', bob, 'water')).text()).not.toContain(today);
		await expect(call('alice', alice, 'profiles')).rejects.toMatchObject({ status: 400 });
	});
});

describe('Invoice part-payments and PayID (Test Alice)', () => {
	let invoice = '';
	beforeAll(async () => {
		const p = form({ name: 'Alice Test Consulting', abn: '51 824 753 556', accent: '#1e6fd9', prefix: 'INV-', next_number: '1', terms_days: '14', logo: 'keep', payid: '0400 000 000' });
		expect(await inv.saveProfile(alice, p)).toMatchObject({ ok: true });
		const c = await inv.addClient(alice, form({ company: 'Example Pty Ltd' }));
		const r = await inv.createInvoice(alice, form({ client_id: (c as { id: string }).id }));
		invoice = (r as { id: string }).id;
		await inv.saveDraft(alice, form({ id: invoice, client_id: (c as { id: string }).id, issue_date: today, due_date: addDays(today, 14), description: 'Support work', quantity: '2', rate: '50' }));
	});

	it('PayID saves and is copied onto the sent invoice', async () => {
		expect((await inv.loadProfile(alice))?.payid).toBe('0400 000 000');
		expect(await inv.addPayment(alice, form({ id: invoice, amount: '10' }))).toMatchObject({ ok: false, message: expect.stringMatching(/sent invoices/) });
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'sent' }))).toMatchObject({ ok: true });
		const one = await inv.loadInvoice(alice, invoice);
		expect(one.invoice?.snapshot?.business).toMatchObject({ payid: '0400 000 000' });
	});

	it('part-payments add up to paid; never more than owing; removing one reopens it', async () => {
		expect(await inv.addPayment(alice, form({ id: invoice, amount: '40', paid_on: today, note: 'first half' }))).toMatchObject({ ok: true, message: '$40.00 recorded. $60.00 still owing.' });
		expect(await inv.addPayment(alice, form({ id: invoice, amount: '70' }))).toMatchObject({ ok: false, message: expect.stringContaining('$60.00') });
		expect(await inv.addPayment(alice, form({ id: invoice, amount: '0' }))).toMatchObject({ ok: false });
		expect(await inv.addPayment(alice, form({ id: invoice, amount: '10', paid_on: addDays(today, 1) }))).toMatchObject({ ok: false, message: expect.stringMatching(/future/) });
		expect(await inv.addPayment(alice, form({ id: invoice, amount: '60', paid_on: today }))).toMatchObject({ ok: true, message: expect.stringMatching(/Paid in full/) });
		expect((await inv.loadInvoice(alice, invoice)).invoice).toMatchObject({ status: 'paid', paid_on: today });
		const payments = await inv.loadPayments(alice, invoice);
		expect(payments.map((p) => p.amount_cents)).toEqual([4000, 6000]);
		expect(await inv.removePayment(alice, form({ id: invoice, payment: payments[1].id }))).toMatchObject({ ok: true, message: 'Payment removed. $60.00 still owing.' });
		expect((await inv.loadInvoice(alice, invoice)).invoice).toMatchObject({ status: 'sent', paid_on: null });
	});

	it("Bob can't see, add to or remove Alice's payments", async () => {
		const [p] = await inv.loadPayments(alice, invoice);
		expect((await bob.from('invoice_payments').select('id').eq('invoice_id', invoice)).data ?? []).toEqual([]);
		expect(await inv.addPayment(bob, form({ id: invoice, amount: '1' }))).toMatchObject({ ok: false });
		expect((await bob.from('invoice_payments').insert({ invoice_id: invoice, paid_on: today, amount_cents: 100 })).error).not.toBeNull();
		expect(await inv.removePayment(bob, form({ id: invoice, payment: p.id }))).toMatchObject({ ok: false });
		expect(await inv.loadPayments(alice, invoice)).toHaveLength(1);
	});
});

describe('Meal plan (Test Alice)', () => {
	let recipe = '';
	beforeAll(async () => {
		const { data } = await alice.from('recipes').insert({ title: 'L1 fried rice' }).select('id').single();
		recipe = data!.id;
		await alice.from('recipe_ingredients').insert([
			{ recipe_id: recipe, position: 0, name: 'Rice', aisle: 'pantry' },
			{ recipe_id: recipe, position: 1, name: 'Eggs', aisle: 'dairy_eggs' },
			{ recipe_id: recipe, position: 2, name: 'Peas', aisle: 'frozen' }
		]);
		await alice.from('pantry_items').insert({ name: 'Eggs', level: 'plenty' });
		await alice.from('shopping_items').insert({ name: 'Peas' });
	});

	it('saves the week, then adds only the missing ingredients', async () => {
		const tomorrow = addDays(today, 1);
		expect(await food.saveMealPlan(alice, form({ [`plan_${today}_dinner`]: recipe, [`plan_${tomorrow}_lunch`]: recipe }))).toMatchObject({ ok: true, message: 'Meal plan saved: 2 meals planned.' });
		expect(await food.saveMealPlan(alice, form({ [`plan_${today}_dinner`]: 'not-a-recipe' }))).toMatchObject({ ok: false });
		const plan = await food.loadMealPlan(alice, today, loadTracker());
		expect(plan.map((p) => [p.day, p.slot]).sort()).toEqual([[today, 'dinner'], [tomorrow, 'lunch']].sort());
		expect(await food.planToList(alice)).toMatchObject({ ok: true, message: 'Added 1 to the shopping list (you already have the rest).' });
		expect(((await alice.from('shopping_items').select('name')).data ?? []).map((s) => s.name).sort()).toEqual(['Peas', 'Rice']);
		expect(await food.planToList(alice)).toMatchObject({ ok: true, message: 'You already have everything for the plan.' });
	});

	it("Bob can't see Alice's plan or plan with her recipes", async () => {
		expect((await bob.from('meal_plan').select('id').eq('user_id', ids.alice)).data ?? []).toEqual([]);
		expect((await bob.from('meal_plan').insert({ day: today, slot: 'lunch', recipe_id: recipe })).error).not.toBeNull();
		expect(await food.saveMealPlan(bob, form({ [`plan_${today}_dinner`]: recipe }))).toMatchObject({ ok: false });
		expect(await food.loadMealPlan(alice, today, loadTracker())).toHaveLength(2);
	});
});
