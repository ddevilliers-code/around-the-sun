// Batch Q-2 (Dave, 14 Dec 2026): search in the top bar. A plain word match over your own
// things, through the same per-person database rules as everything else: it can't cross
// people, it only reads, and what you type goes nowhere. Made-up data only, as Test Alice and
// Test Bob on the TEST database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { SEARCH_MAX, SEARCH_PER_GROUP, cleanQuery, likePattern, searchWords } from '../src/lib/search.ts';
import { searchAll } from '../src/lib/server/search.ts';
import { SEARCH, areaLabel, areaOf, AREAS, STAGES, EXTRAS } from '../src/lib/sections.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import * as searchPage from '../src/routes/(app)/search/+page.server.ts';
import { capture, remove } from '../src/lib/server/tasks.ts';
import { todayFor } from '../src/lib/server/tasks.ts';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Search: what you type (logic)', () => {
	it('is trimmed, squeezed and cut to length; under two letters looks for nothing', () => {
		expect(cleanQuery('   weekly    shop  ')).toBe('weekly shop');
		expect(cleanQuery('x'.repeat(200))).toHaveLength(SEARCH_MAX);
		expect(cleanQuery(null)).toBe('');
		expect(searchWords('a')).toEqual([]);
		expect(searchWords('')).toEqual([]);
		expect(searchWords('pay the rent on time please')).toEqual(['pay', 'the', 'rent', 'on']);
	});
	it('the database’s "anything" signs are made plain, and list-breaking signs are dropped', () => {
		expect(likePattern('rent')).toBe('%rent%');
		expect(likePattern('100%')).toBe('%100\\%%');
		expect(likePattern('a_b')).toBe('%a\\_b%');
		expect(likePattern('x,y)("z\'*')).toBe('%xyz%');
	});
});

describe('Search: where it lives and what it can do', () => {
	it('sits in the top bar, not in the menu, and works as a plain form', () => {
		expect([...STAGES, ...AREAS, ...EXTRAS].map((s) => s.href)).not.toContain('/search');
		expect(areaLabel('/search')).toBe('Search');
		expect(areaOf('/search')).toBe(SEARCH.href);
		// Batch Y-1: the box is its own part now (it offers suggestions while you type). It is still a
		// plain form underneath, so it works before the page's scripts load.
		const frame = read('src/routes/(app)/+layout.svelte');
		expect(frame).toContain('<SearchBox />');
		expect(read('src/lib/components/SearchBox.svelte')).toMatch(/<form method="GET" action="\/search" role="search"/);
		expect(frame).toContain('class="find-link" href="/search"');
	});
	it('is read-only: the screen has no actions, and the lookups never write', () => {
		expect('actions' in searchPage).toBe(false);
		const code = read('src/lib/server/search.ts');
		expect(code).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/);
		expect(read('src/routes/(app)/search/+page.svelte')).not.toMatch(/method="POST"/);
	});
	it('no AI, no outside service, nothing kept: no web call, no AI code, no agent action', () => {
		// Batch Y-1: bank transactions are searched too, and bank text that reads like an instruction keeps
		// its warning mark. The check that spots it is a plain list of patterns that happens to live in the
		// AI folder: that one import line is allowed, and nothing else from there (tests/y1.test.ts checks
		// it calls no AI). The files the search grew in Y-1 are held to the same promise.
		const flagCheck = "import { looksLikeInstructions } from './ai/dump-sorter.ts';";
		expect(read('src/lib/server/search.ts').split(flagCheck)).toHaveLength(2);
		for (const f of ['src/lib/server/search.ts', 'src/lib/search.ts', 'src/lib/search-places.ts', 'src/lib/search-links.ts', 'src/lib/show-hit.ts', 'src/routes/(app)/search/+page.server.ts', 'src/routes/(app)/search/+page.svelte', 'src/routes/(app)/search/suggest/+server.ts']) {
			expect(read(f).replace(flagCheck, ''), f).not.toMatch(/fetch\(|https?:\/\/|\/ai\/|anthropic|localStorage|remember\(/i);
		}
		expect(Object.keys(ACTIONS).filter((a) => /search/i.test(a))).toEqual([]);
		expect(existsSync('supabase/migrations/0042_search.sql')).toBe(false);
	});
});

// ---- against the TEST database ------------------------------------------------------

let ids: Record<TestUser, string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
const admin = adminClient();
const WORD = 'zebraquokka'; // a made-up word nothing else uses
const titles = (r: Awaited<ReturnType<typeof searchAll>>, key?: string) => r.groups.filter((g) => !key || g.key === key).flatMap((g) => g.hits.map((h) => h.title));

async function wipe() {
	const mine = Object.values(ids);
	await admin.from('tasks').delete().in('user_id', mine).ilike('title', `%${WORD}%`);
	await admin.from('events').delete().in('user_id', mine).ilike('title', `%${WORD}%`);
	await admin.from('shopping_items').delete().in('user_id', mine).ilike('name', `%${WORD}%`);
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	await wipe();
	const today = await todayFor(alice);
	expect((await capture(alice, `Alice ${WORD} task one`)).ok).toBe(true);
	expect((await capture(alice, `Alice ${WORD} 100% done_soon`)).ok).toBe(true);
	expect((await capture(alice, `Alice ${WORD} binned`)).ok).toBe(true);
	expect((await capture(bob, `Bob ${WORD} secret task`)).ok).toBe(true);
	const cat = async (db: SupabaseClient) => (await db.from('categories').select('id').limit(1).single()).data!.id as string;
	expect((await alice.from('events').insert({ title: `Alice ${WORD} dentist`, category_id: await cat(alice), day: today, starts: '10:00', ends: '11:00' })).error).toBeNull();
	expect((await bob.from('events').insert({ title: `Bob ${WORD} meeting`, category_id: await cat(bob), day: today, starts: '10:00', ends: '11:00' })).error).toBeNull();
	expect((await alice.from('shopping_items').insert({ name: `${WORD} milk` })).error).toBeNull();
	const binned = (await alice.from('tasks').select('id').eq('title', `Alice ${WORD} binned`).single()).data!.id as string;
	expect((await remove(alice, binned)).ok).toBe(true);
}, 60_000);
afterAll(async () => {
	await wipe();
});

describe('Search: yours only', () => {
	it('every group reads without a problem (all the tables and fields exist)', async () => {
		const r = await searchAll(alice, WORD);
		expect(r.couldNotLoad).toEqual([]);
	});
	it('finds your things in groups, each with a link to where it lives', async () => {
		const r = await searchAll(alice, WORD);
		expect(r.groups.map((g) => g.key)).toEqual(expect.arrayContaining(['tasks', 'events', 'shopping']));
		expect(titles(r, 'tasks').sort()).toEqual([`Alice ${WORD} 100% done_soon`, `Alice ${WORD} task one`]);
		expect(titles(r, 'events')).toEqual([`Alice ${WORD} dentist`]);
		// Batch Y-1: a link opens the thing itself: it names the row (show=) and, where needed, the section to open (fold=).
		expect(r.groups.find((g) => g.key === 'events')!.hits[0].href).toMatch(/^\/calendar\?m=\d{4}-\d{2}&d=\d{4}-\d{2}-\d{2}&show=[0-9a-f-]{36}$/);
		const milk = r.groups.find((g) => g.key === 'shopping')!.hits[0];
		expect(milk.title).toBe(`${WORD} milk`);
		expect(milk.href).toMatch(/^\/food\?show=[0-9a-f-]{36}&fold=food-shopping,food-shopping-[a-z_]+$/);
		for (const g of r.groups) for (const h of g.hits) expect(h.href.startsWith('/'), h.href).toBe(true);
	});
	it('never returns another person’s things, whichever way round', async () => {
		const a = titles(await searchAll(alice, WORD));
		const b = titles(await searchAll(bob, WORD));
		expect(a.some((t) => t.startsWith('Bob'))).toBe(false);
		expect(b.sort()).toEqual([`Bob ${WORD} meeting`, `Bob ${WORD} secret task`]);
		expect(titles(await searchAll(bob, 'Alice'))).toEqual([]);
		expect(titles(await searchAll(alice, `${WORD} secret`))).toEqual([]);
	});
	it('every word must match, in any order; a deleted task is not found', async () => {
		expect(titles(await searchAll(alice, `task ${WORD}`), 'tasks')).toEqual([`Alice ${WORD} task one`]);
		expect(titles(await searchAll(alice, `${WORD} nothinglikethis`))).toEqual([]);
		expect(titles(await searchAll(alice, `${WORD} binned`))).toEqual([]);
	});
	it('odd characters are just characters: % and _ are not "anything", and commas or brackets break nothing', async () => {
		expect(titles(await searchAll(alice, `${WORD} 100%`), 'tasks')).toEqual([`Alice ${WORD} 100% done_soon`]);
		expect(titles(await searchAll(alice, `${WORD} done_soon`), 'tasks')).toEqual([`Alice ${WORD} 100% done_soon`]);
		expect(titles(await searchAll(alice, `${WORD} done%soon`))).toEqual([]);
		expect(titles(await searchAll(alice, '%%'))).toEqual([]);
		expect(titles(await searchAll(alice, '__'))).toEqual([]);
		const odd = await searchAll(alice, `${WORD},id.neq.0) or (1`);
		expect(odd.couldNotLoad).toEqual([]);
		expect(titles(odd).some((t) => t.startsWith('Bob'))).toBe(false);
	});
	it('each group stops at a few results', async () => {
		const r = await searchAll(alice, 'a');
		expect(r.groups).toEqual([]); // one letter looks for nothing
		for (const g of (await searchAll(alice, 'al')).groups) expect(g.hits.length).toBeLessThanOrEqual(SEARCH_PER_GROUP);
	});
	it('the screen: signed out goes to login; signed in gets results for ?q=', async () => {
		const ev = (db: SupabaseClient | null, who: TestUser | null, q: string) => ({ locals: { supabase: db, user: who ? { id: ids[who] } : null }, url: new URL(`http://localhost/search?q=${encodeURIComponent(q)}`) }) as never;
		await expect(searchPage.load(ev(null, null, WORD))).rejects.toMatchObject({ status: 303, location: '/login' });
		const d = (await searchPage.load(ev(alice, 'alice', `  ${WORD}  `))) as { q: string; tooShort: boolean; groups: { key: string }[] };
		expect(d.q).toBe(WORD);
		expect(d.groups.length).toBeGreaterThan(0);
		expect(((await searchPage.load(ev(alice, 'alice', 'z'))) as { tooShort: boolean }).tooShort).toBe(true);
	});
});
