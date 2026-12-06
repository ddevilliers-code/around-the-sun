// The Dev board (batch K-0, Dave, 4 Dec 2026). Requests for the app itself ("add later" or
// "build this"), kept on the app_ideas table so ideas saved from Ask land here too.
// Only developers see it (public.developers, which the app can read but never change).
// Row-level security keeps each person to their own cards (0024_dev_board.sql); the
// database also refuses unknown statuses, over-long reports and odd test links.
// Nothing here approves anything: approvals only come from Dave in the Claude app chat.
import type { SupabaseClient } from '@supabase/supabase-js';
import { UUID, cleanText } from '../checks.ts';
import { no, ok, type Result } from './result.ts';
import { MAX_REPORT, MAX_REQUEST, TEST_URL, isKind, isStatus, type Card } from '../dev-board.ts';

export type { Card };

/** Are you on the developer list? Anything unreadable counts as no. */
export async function isDeveloper(db: SupabaseClient): Promise<boolean> {
	const { data, error } = await db.from('developers').select('user_id').maybeSingle();
	return !error && !!data;
}

export async function loadBoard(db: SupabaseClient): Promise<Card[]> {
	const { data, error } = await db
		.from('app_ideas')
		.select('id, text, screen, kind, status, report, test_url, created_at, updated_at')
		.order('updated_at', { ascending: false });
	if (error) throw new Error('Could not load the board.');
	return (data ?? []) as Card[];
}

export async function addRequest(db: SupabaseClient, rawText: unknown, rawKind: unknown): Promise<Result> {
	const text = cleanText(rawText);
	if (!text) return no('Type or say what you’d like first.');
	if (text.length > MAX_REQUEST) return no(`That’s too long for one request (up to ${MAX_REQUEST} characters). Split it in two.`);
	if (!isKind(rawKind)) return no('Choose “Add to do-later” or “Build this”.');
	const { error } = await db.from('app_ideas').insert({ text, kind: rawKind, screen: '/dev' });
	if (error) return no('Could not save that. Try again.');
	return ok(rawKind === 'build' ? 'Added. Tell Claude “check the board” in the Claude app.' : 'Added to the do-later pile.');
}

export interface CardChange {
	id: unknown;
	text: unknown;
	kind: unknown;
	status: unknown;
	report: unknown;
	test_url: unknown;
}

/** Edits one of your own cards. Everything is checked here and again by the database. */
export async function updateRequest(db: SupabaseClient, c: CardChange): Promise<Result> {
	const id = String(c.id ?? '');
	if (!UUID.test(id)) return no('That card wasn’t found.');
	const text = cleanText(c.text);
	if (!text) return no('A request can’t be empty.');
	if (text.length > MAX_REQUEST) return no(`That’s too long (up to ${MAX_REQUEST} characters).`);
	if (!isKind(c.kind)) return no('Unknown kind of request.');
	if (!isStatus(c.status)) return no('Unknown status.');
	const report = cleanText(c.report);
	if (report.length > MAX_REPORT) return no(`The report is too long (up to ${MAX_REPORT} characters).`);
	const testUrl = cleanText(c.test_url);
	if (testUrl && !TEST_URL.test(testUrl)) return no('A test link must be a private test version: https://….vercel.app');
	const { data, error } = await db
		.from('app_ideas')
		.update({ text, kind: c.kind, status: c.status, report, test_url: testUrl, updated_at: new Date().toISOString() })
		.eq('id', id)
		.select('id');
	if (error) return no('Could not save that card. Try again.');
	if (!data?.length) return no('That card wasn’t found.');
	return ok('Card saved.');
}

/** Delete your own card (row-level security keeps it to your own). */
export async function deleteRequest(db: SupabaseClient, id: unknown): Promise<Result> {
	const key = String(id ?? '');
	if (!UUID.test(key)) return no('That card wasn’t found.');
	const { data, error } = await db.from('app_ideas').delete().eq('id', key).select('id');
	if (error || !data?.length) return no('That card wasn’t found.');
	return ok('Card deleted.');
}
