// Batch K-0 (Dave, 4 Dec 2026): the Dev tab. Requests for the app and how each is going,
// only for people on the developer list, own cards only. Made-up data for Test Alice
// (a developer here) and Test Bob (not one), TEST project only.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { form } from './form-data.ts';
import { addRequest, deleteRequest, isDeveloper, loadBoard, moveCard, queueCards, updateRequest } from '../src/lib/server/dev-board.ts';
import { saveIdeas } from '../src/lib/server/app-ideas.ts';
import { GROUP_OF, MAX_BATCH, STATUSES, TEST_URL, subjectOf } from '../src/lib/dev-board.ts';
import { isTestVersion, liveOrLocal } from '../src/lib/server/where.ts';
import { actions, load } from '../src/routes/(app)/dev/+page.server.ts';
import { GET as backupRoute } from '../src/routes/api/cron/backup/+server.ts';

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

beforeAll(async () => {
	ids = await ensureTestUsers();
	const admin = adminClient();
	// Only the setup key (never the app) can change the developer list.
	const add = await admin.from('developers').upsert({ user_id: ids.alice });
	if (add.error) throw add.error;
	await admin.from('developers').delete().eq('user_id', ids.bob);
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);

beforeEach(async () => {
	await adminClient().from('app_ideas').delete().in('user_id', [ids.alice, ids.bob]);
});

afterAll(async () => {
	await adminClient().from('app_ideas').delete().in('user_id', [ids.alice, ids.bob]);
});

const cardOf = async (db: SupabaseClient) => (await loadBoard(db))[0];
const change = (id: string, extra: Record<string, unknown> = {}) => ({ id, text: 'Bigger save button', kind: 'build', status: 'planned', report: '', test_url: '', ...extra });

describe('Adding requests', () => {
	it('"Add to do-later" and "Build this" both land on your board as New', async () => {
		expect((await addRequest(alice, '  Make the save button bigger  ', 'build')).ok).toBe(true);
		expect((await addRequest(alice, 'A dark map', 'later')).ok).toBe(true);
		const board = await loadBoard(alice);
		expect(board.map((c) => [c.text, c.kind, c.status, c.screen]).sort()).toEqual([
			['A dark map', 'later', 'new', '/dev'],
			['Make the save button bigger', 'build', 'new', '/dev']
		]);
	});

	it('refuses an empty request, an unknown kind, or one over 2,000 characters', async () => {
		expect((await addRequest(alice, '   ', 'build')).ok).toBe(false);
		expect((await addRequest(alice, 'x', 'deploy')).ok).toBe(false);
		expect((await addRequest(alice, 'x'.repeat(2001), 'later')).ok).toBe(false);
		expect((await addRequest(alice, 'x'.repeat(2000), 'later')).ok).toBe(true);
		// The database itself refuses too.
		expect((await alice.from('app_ideas').insert({ text: 'x'.repeat(2001) })).error).not.toBeNull();
		expect((await alice.from('app_ideas').insert({ text: 'x', kind: 'deploy' })).error).not.toBeNull();
	});

	it('ideas saved from Ask still save, and show on the board as Add later · New', async () => {
		expect((await saveIdeas(alice, ['Make Today calmer'], '/today')).ok).toBe(true);
		expect(await cardOf(alice)).toMatchObject({ text: 'Make Today calmer', kind: 'later', status: 'new', screen: '/today' });
	});
});

describe('Updating cards', () => {
	it('status, report and test link are saved', async () => {
		await addRequest(alice, 'Bigger save button', 'build');
		const c = await cardOf(alice);
		const r = await updateRequest(alice, change(c.id, { status: 'testing', report: 'Done on the test version.', test_url: 'https://around-the-sun-git-dev-x-team.vercel.app/food' }));
		expect(r.ok).toBe(true);
		expect(await cardOf(alice)).toMatchObject({ status: 'testing', report: 'Done on the test version.', test_url: 'https://around-the-sun-git-dev-x-team.vercel.app/food' });
		// The first time comes from the database's clock, the second from this computer's: allow a few seconds between them.
		expect((await cardOf(alice)).updated_at).not.toBe(c.updated_at);
		expect(Date.parse((await cardOf(alice)).updated_at)).toBeGreaterThanOrEqual(Date.parse(c.updated_at) - 5_000);
	});

	it('every listed status is allowed; anything else is refused (here and by the database)', async () => {
		await addRequest(alice, 'x', 'build');
		const { id } = await cardOf(alice);
		for (const s of STATUSES) expect((await updateRequest(alice, change(id, { status: s }))).ok, s).toBe(true);
		expect((await updateRequest(alice, change(id, { status: 'approved' }))).ok).toBe(false);
		expect((await alice.from('app_ideas').update({ status: 'approved' }).eq('id', id)).error).not.toBeNull();
	});

	it('a report over 4,000 characters is refused', async () => {
		await addRequest(alice, 'x', 'build');
		const { id } = await cardOf(alice);
		expect((await updateRequest(alice, change(id, { report: 'r'.repeat(4001) }))).ok).toBe(false);
		expect((await alice.from('app_ideas').update({ report: 'r'.repeat(4001) }).eq('id', id)).error).not.toBeNull();
		expect((await updateRequest(alice, change(id, { report: 'r'.repeat(4000) }))).ok).toBe(true);
	});

	it('a test link must be a private test version (https://….vercel.app)', async () => {
		await addRequest(alice, 'x', 'build');
		const { id } = await cardOf(alice);
		for (const bad of ['http://around-the-sun.vercel.app', 'javascript:alert(1)', 'https://evil.example/x', 'https://vercel.app.evil.example', 'https://a.vercel.app.evil.com/'])
			expect((await updateRequest(alice, change(id, { test_url: bad }))).ok, bad).toBe(false);
		expect((await alice.from('app_ideas').update({ test_url: 'https://evil.example/x' }).eq('id', id)).error).not.toBeNull();
		expect(TEST_URL.test('https://around-the-sun-abc123-team.vercel.app')).toBe(true);
		expect((await updateRequest(alice, change(id, { test_url: '' }))).ok).toBe(true);
	});

	it('who a card belongs to and where it came from can’t be changed', async () => {
		await addRequest(alice, 'x', 'build');
		const { id } = await cardOf(alice);
		expect((await alice.from('app_ideas').update({ user_id: ids.bob }).eq('id', id)).error).not.toBeNull();
		expect((await alice.from('app_ideas').update({ screen: '/elsewhere' }).eq('id', id)).error).not.toBeNull();
	});
});

describe('Your board is yours only (test 7)', () => {
	it('Bob can’t see, change or delete Alice’s cards', async () => {
		await addRequest(alice, 'Alice’s secret plan', 'build');
		const { id } = await cardOf(alice);
		expect(await loadBoard(bob)).toEqual([]);
		expect((await updateRequest(bob, change(id, { status: 'live' }))).ok).toBe(false);
		expect((await bob.from('app_ideas').delete().eq('id', id).select('id')).data ?? []).toEqual([]);
		expect(await deleteRequest(bob, id)).toEqual({ ok: false, message: 'That card wasn’t found.' });
		expect(await cardOf(alice)).toMatchObject({ status: 'new', text: 'Alice’s secret plan' });
	});

	it('you can delete your own card', async () => {
		await addRequest(alice, 'Delete me', 'later');
		const { id } = await cardOf(alice);
		expect((await deleteRequest(alice, 'not-an-id')).ok).toBe(false);
		expect((await deleteRequest(alice, id)).message).toBe('Card deleted.');
		expect(await loadBoard(alice)).toEqual([]);
	});
});

describe('Only developers see the Dev tab, and the app can’t make anyone one', () => {
	it('Alice is on the list here, Bob isn’t', async () => {
		expect(await isDeveloper(alice)).toBe(true);
		expect(await isDeveloper(bob)).toBe(false);
	});

	it('nobody can add, change or remove a developer from the app, not even for themselves', async () => {
		expect((await bob.from('developers').insert({ user_id: ids.bob })).error).not.toBeNull();
		expect((await alice.from('developers').insert({ user_id: ids.bob })).error).not.toBeNull();
		expect((await alice.from('developers').update({ added_at: new Date().toISOString() }).eq('user_id', ids.alice)).error).not.toBeNull();
		expect((await alice.from('developers').delete().eq('user_id', ids.alice)).error).not.toBeNull();
		// Bob reading the list sees nothing (not even that Alice is on it).
		expect((await bob.from('developers').select('user_id')).data ?? []).toEqual([]);
		expect(await isDeveloper(bob)).toBe(false);
	});

	const event = (db: SupabaseClient, who: TestUser, body?: FormData) =>
		({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/dev', { method: 'POST', body }) }) as never;

	const notHere = async (p: unknown) => {
		try {
			await p;
		} catch (e) {
			return isHttpError(e) && e.status === 404;
		}
		return false;
	};

	it('Bob gets “That page isn’t here”, from the page and from every button', async () => {
		expect(await notHere(Promise.resolve(load(event(bob, 'bob'))))).toBe(true);
		expect(await notHere(actions.add(event(bob, 'bob', form({ text: 'sneaky', kind: 'build' }))))).toBe(true);
		expect(await notHere(actions.update(event(bob, 'bob', form({ id: '00000000-0000-0000-0000-000000000000', text: 'x', kind: 'build', status: 'live' }))))).toBe(true);
		expect(await notHere(actions.remove(event(bob, 'bob', form({ id: '00000000-0000-0000-0000-000000000000' }))))).toBe(true);
		expect(await loadBoard(bob)).toEqual([]);
	});

	it('Alice sees her board and can add to it', async () => {
		const r = (await actions.add(event(alice, 'alice', form({ text: 'Bigger buttons', kind: 'build' })))) as { message: string };
		expect(r.message).toMatch(/check the board/);
		const page = (await load(event(alice, 'alice'))) as { cards: { text: string }[] };
		expect(page.cards.map((c) => c.text)).toEqual(['Bigger buttons']);
	});
});

describe('Test versions never back up the real database', () => {
	it('knows where it runs', () => {
		expect(isTestVersion('preview')).toBe(true);
		expect(isTestVersion('production')).toBe(false);
		expect(isTestVersion(undefined)).toBe(false);
		expect(liveOrLocal({ VERCEL: '1', VERCEL_ENV: 'production' })).toBe(true);
		expect(liveOrLocal({})).toBe(true); // on a computer (the tests)
		expect(liveOrLocal({ VERCEL: '1', VERCEL_ENV: 'preview' })).toBe(false);
		expect(liveOrLocal({ VERCEL: '1' })).toBe(false); // on Vercel but unsure where: no
		expect(liveOrLocal({ VERCEL_ENV: 'development' })).toBe(false);
	});

	it('the nightly backup refuses to run on a test version, even with the right secret', async () => {
		const saved = { ...process.env };
		Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'preview', CRON_SECRET: 'test-secret-for-this-check' });
		try {
			await backupRoute({ request: new Request('http://localhost/api/cron/backup', { headers: { authorization: 'Bearer test-secret-for-this-check' } }) } as never);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		} finally {
			for (const k of ['VERCEL', 'VERCEL_ENV', 'CRON_SECRET']) {
				if (saved[k] === undefined) delete process.env[k];
				else process.env[k] = saved[k];
			}
		}
	});
});

// Batch K-1 (Dave, 6 Dec 2026): headings, four sections, Build buttons and batches.
// The Build buttons only queue a card for Claude; nothing here approves anything.
describe('Headings, sections, Build and batches', () => {
	const ev = (db: SupabaseClient, who: TestUser, body?: FormData) =>
		({ locals: { supabase: db, user: { id: ids[who] } }, request: new Request('http://localhost/dev', { method: 'POST', body }) }) as never;
	const add = async (text: string) => {
		await addRequest(alice, text, 'later');
		return (await loadBoard(alice)).find((c) => c.text === text)!.id;
	};

	it('a heading is the words before the first ":" or line break, cut to about 70 characters', () => {
		expect(subjectOf('Money section (batch D): first get the spreadsheet')).toBe('Money section (batch D)');
		expect(subjectOf('Make the save button bigger\nOn the Food screen')).toBe('Make the save button bigger');
		expect(subjectOf('Ratio 3:1 is too faint')).toBe('Ratio 3:1 is too faint'); // a colon needs a space after it
		const long = subjectOf('x'.repeat(200));
		expect(long.length).toBeLessThanOrEqual(70);
		expect(long.endsWith('…')).toBe(true);
	});

	it('four sections: Planned, In progress (building or testing only), Done, Parked', () => {
		expect(STATUSES.filter((s) => GROUP_OF[s] === 'planned').sort()).toEqual(['filed', 'new', 'planned', 'queued']);
		expect(STATUSES.filter((s) => GROUP_OF[s] === 'in-progress').sort()).toEqual(['building', 'testing']);
		expect(STATUSES.filter((s) => GROUP_OF[s] === 'done')).toEqual(['live']);
		expect(STATUSES.filter((s) => GROUP_OF[s] === 'parked')).toEqual(['parked']);
	});

	it('Build queues one card; Build these together queues several under one batch name', async () => {
		const one = await add('One');
		const r = (await actions.queue(ev(alice, 'alice', form({ id: one })))) as { message: string };
		expect(r.message).toMatch(/check the board/);
		const [a, b, c] = [await add('A'), await add('B'), await add('C')];
		const many = (await actions.queueMany(ev(alice, 'alice', form({ ids: [a, b, c], batch: 'Batch 6 Dec 14:05' })))) as { message: string };
		expect(many.message).toMatch(/Queued 3 cards as one batch/);
		const board = await loadBoard(alice);
		expect(board.find((x) => x.id === one)).toMatchObject({ status: 'queued', batch: '' });
		for (const id of [a, b, c]) expect(board.find((x) => x.id === id)).toMatchObject({ status: 'queued', batch: 'Batch 6 Dec 14:05' });
	});

	it('only New, do-later or parked cards can be queued; nothing else is touched', async () => {
		const id = await add('Being built');
		await updateRequest(alice, change(id, { text: 'Being built', status: 'building' }));
		expect((await queueCards(alice, [id], '')).ok).toBe(false);
		expect((await loadBoard(alice))[0].status).toBe('building');
	});

	it('refuses odd ids, no ids, too many cards or a long batch name', async () => {
		const id = await add('X');
		expect((await queueCards(alice, [], '')).ok).toBe(false);
		expect((await queueCards(alice, ['nope'], '')).ok).toBe(false);
		expect((await queueCards(alice, Array.from({ length: MAX_BATCH + 1 }, () => crypto.randomUUID()), '')).ok).toBe(false);
		expect((await queueCards(alice, [id], 'b'.repeat(61))).ok).toBe(false);
		expect((await alice.from('app_ideas').update({ batch: 'b'.repeat(61) }).eq('id', id)).error).not.toBeNull();
		expect((await alice.from('app_ideas').update({ status: 'shipped' }).eq('id', id)).error).not.toBeNull();
	});

	it('Bob can’t queue, unqueue or park Alice’s cards', async () => {
		const id = await add('Alice only');
		expect((await queueCards(bob, [id], 'x')).ok).toBe(false);
		expect((await moveCard(bob, id, 'parked')).ok).toBe(false);
		expect((await loadBoard(alice))[0]).toMatchObject({ status: 'new', batch: '' });
	});

	it('Not now takes a queued card back to New; Park parks any card', async () => {
		const id = await add('Maybe');
		expect((await moveCard(alice, id, 'new')).ok).toBe(false); // not queued yet
		await queueCards(alice, [id], 'Batch');
		expect((await moveCard(alice, id, 'new')).message).toBe('Taken off the queue.');
		expect((await loadBoard(alice))[0]).toMatchObject({ status: 'new', batch: '' });
		expect((await moveCard(alice, id, 'parked')).message).toBe('Parked.');
		expect((await loadBoard(alice))[0].status).toBe('parked');
	});

	it('Save answers “Saved ✓”, the change sticks, and cards keep their place', async () => {
		const first = await add('First');
		await add('Second');
		const r = (await actions.update(ev(alice, 'alice', form({ id: first, text: 'First, edited', kind: 'later', status: 'new', report: '', test_url: '' })))) as { message: string };
		expect(r.message).toBe('Saved ✓');
		const board = await loadBoard(alice);
		expect(board.map((c) => c.text)).toEqual(['Second', 'First, edited']); // newest first, not moved by saving
	});

	it('Bob gets “That page isn’t here” from the new buttons too', async () => {
		const zero = '00000000-0000-0000-0000-000000000000';
		for (const p of [
			() => actions.queue(ev(bob, 'bob', form({ id: zero }))),
			() => actions.queueMany(ev(bob, 'bob', form({ ids: [zero], batch: 'x' }))),
			() => actions.unqueue(ev(bob, 'bob', form({ id: zero }))),
			() => actions.park(ev(bob, 'bob', form({ id: zero })))
		]) {
			await expect(Promise.resolve(p())).rejects.toSatisfy((e) => isHttpError(e) && e.status === 404);
		}
	});
});
