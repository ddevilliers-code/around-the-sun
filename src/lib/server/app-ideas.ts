// App ideas (batch J-0): things you said about the app itself ("make this button bigger"),
// saved by your own click from the Ask panel and listed in Settings to pass on for building.
// The app never changes its own code. Row-level security keeps each person to their own
// ideas (0023_app_ideas.sql); the database also refuses empty or over-long ideas.
import type { SupabaseClient } from '@supabase/supabase-js';
import { UUID, cleanText } from '../checks.ts';
import { no, ok, type Result } from './result.ts';

export const MAX_IDEA = 500;

export interface AppIdea {
	id: string;
	text: string;
	screen: string;
	created_at: string;
}

export async function loadIdeas(db: SupabaseClient): Promise<AppIdea[]> {
	const { data, error } = await db.from('app_ideas').select('id, text, screen, created_at').order('created_at', { ascending: false });
	if (error) throw new Error('Could not load app ideas.');
	return data ?? [];
}

/** Saves one or more ideas (your own click). Empty ones are skipped. */
export async function saveIdeas(db: SupabaseClient, texts: unknown[], screen: unknown): Promise<Result> {
	const where = cleanText(screen).slice(0, 60);
	const rows = texts
		.map((t) => cleanText(t).slice(0, MAX_IDEA))
		.filter(Boolean)
		.slice(0, 20)
		.map((text) => ({ text, screen: where }));
	if (!rows.length) return no('Nothing to save.');
	const { error } = await db.from('app_ideas').insert(rows);
	if (error) return no('Could not save that. Try again.');
	return ok(rows.length === 1 ? 'Saved to App ideas (Settings).' : `Saved ${rows.length} ideas to App ideas (Settings).`);
}

export async function deleteIdea(db: SupabaseClient, id: unknown): Promise<Result> {
	const key = String(id ?? '');
	if (!UUID.test(key)) return no('That idea wasn’t found.');
	const { data, error } = await db.from('app_ideas').delete().eq('id', key).select('id');
	if (error || !data?.length) return no('That idea wasn’t found.');
	return ok('Idea removed.');
}
