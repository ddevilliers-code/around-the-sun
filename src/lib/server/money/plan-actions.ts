// The plan page's own forms (batch X-2, Dave's plan of 23 Dec 2026): change a budget line's
// amount where it is shown, and put one category under another. Plain forms, run as you, so
// row-level security keeps each person to their own rows. They change budget lines, the
// grouping of categories and which limit questions you have answered only: no transaction is rewritten and no money moves. Everything else
// on the plan page (give it a job, add a limit, put by) is the existing "save a budget line" form.
import type { SupabaseClient } from '@supabase/supabase-js';
import { LINE_FREQUENCIES, formatMoney, parseMoney } from '../../money.ts';
import { categoryTree } from '../../money-month.ts';
import { nestProblem } from '../../money-plan.ts';
import { UUID } from '../../checks.ts';
import { formId, formText } from '../form-action.ts';
import { no, ok, type Result } from '../result.ts';
import { loadCategories } from './money.ts';

type Db = SupabaseClient;

/** One budget line's amount, changed in place. The line keeps its item, category and how often. */
export async function setLineAmount(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const amount = parseMoney(f.get('amount'));
	if (!UUID.test(id)) return no('That line wasn’t found.');
	if (!amount) return no('The amount doesn’t look right.');
	// What it was, so a limit changed with one press can be put back from the message.
	const before = await db.from('budget_lines').select('amount_cents').eq('id', id).maybeSingle();
	const { data, error } = await db.from('budget_lines').update({ amount_cents: amount }).eq('id', id).select('item, frequency');
	if (error || !data?.length) return no('Could not save that amount.');
	const often = LINE_FREQUENCIES.find((x) => x.value === data[0].frequency)?.label.toLowerCase() ?? '';
	const was = before.data ? Number(before.data.amount_cents) : null;
	return ok(`${data[0].item} is now ${formatMoney(amount)}${often ? ` ${often}` : ''}${was !== null && was !== amount ? ` (it was ${formatMoney(was)})` : ''}.`);
}

/**
 * "Keep mine" on a limit the app brought up ("you usually spend about …"): remembered with the
 * usual figure it was said about (money-plan.ts `usualKey`), so the same question comes back only
 * once what you usually spend has moved by 10% or more. It changes no limit.
 */
export async function keepLimit(db: Db, f: FormData): Promise<Result> {
	const key = formText(f, 'key', 120);
	if (!/^usual:(personal|business):.{1,60}:\d{1,12}$/.test(key)) return no('Nothing to keep.');
	const { error } = await db.from('suggestion_dismissals').upsert({ kind: 'bill', key }, { onConflict: 'user_id,kind,key', ignoreDuplicates: true });
	return error ? no('Could not save that.') : ok('Kept as it is. This comes up again only if what you usually spend moves by 10% or more.');
}

/**
 * Puts one category under another, or (with no parent) lets it stand by itself again. One level
 * deep. Only the grouping is saved: transactions, budget lines and rules keep the category they have.
 */
export async function nestCategory(db: Db, f: FormData): Promise<Result> {
	const name = formText(f, 'name', 40);
	const parent = formText(f, 'parent', 40);
	const rows = await loadCategories(db);
	const problem = nestProblem(name, parent, categoryTree(rows));
	if (problem) return no(problem);
	const find = (n: string) => rows.find((r) => r.name.toLowerCase() === n.toLowerCase());
	const mine = find(name);
	if (!parent) {
		if (!mine?.parent_id) return ok(`“${name}” already stands by itself.`);
		const { data, error } = await db.from('money_categories').update({ parent_id: null }).eq('id', mine.id).select('id');
		return error || !data?.length ? no('Could not change that.') : ok(`“${mine.name}” stands by itself again.`);
	}
	let over = find(parent)?.id ?? null;
	if (!over) {
		const made = await db.from('money_categories').insert({ name: parent }).select('id').single();
		if (made.error || !made.data) return no('Could not save that grouping.');
		over = made.data.id as string;
	}
	const saved = mine ? await db.from('money_categories').update({ parent_id: over }).eq('id', mine.id).select('id') : await db.from('money_categories').insert({ name, parent_id: over }).select('id');
	if (saved.error || !saved.data?.length) return no('Could not save that grouping.');
	return ok(`“${mine?.name ?? name}” now sits under “${find(parent)?.name ?? parent}”. Nothing was rewritten: every transaction keeps the category it has.`);
}
