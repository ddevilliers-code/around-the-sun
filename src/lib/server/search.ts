// Batch Q-2 (Dave, 14 Dec 2026): search in the top bar. A plain "contains these words" match
// over your own things. Every lookup runs as you, through the same per-person database rules
// (row-level security) as the rest of the app, so it can only ever return your own rows.
// It reads and links: it changes nothing, keeps nothing, and sends what you typed nowhere
// (no AI, no outside service).
// Batch Y-1 (Dave, 24 Dec 2026: "anything I search should take me to the right place"): each
// result's address opens the thing itself (src/lib/search-links.ts), and bank transactions
// are searched too. Bank text is data: it is shown as plain text and never acted on; text
// that reads like an instruction keeps its warning mark here, as it does on the Sort page.
import type { SupabaseClient } from '@supabase/supabase-js';
import { shortDate } from '../days.ts';
import { addDays } from '../recurrence.ts';
import { formatIn } from '../money.ts';
import { SEARCH_PER_GROUP, likePattern, searchWords, wordsAsSearched, type SearchGroup, type SearchHit } from '../search.ts';
import { billHome, budgetLineHome, eventHome, goalHome, habitHome, pantryHome, shoppingHome, sideOfAccount, taskHome, transactionHome, type TaskPlace } from '../search-links.ts';
// The one thing search takes from the AI folder is this plain pattern check (no AI is called).
import { looksLikeInstructions } from './ai/dump-sorter.ts';
import { HISTORY_DAYS } from './money/money.ts';
import { todayFor } from './tasks.ts';

type Row = Record<string, unknown>;
const text = (v: unknown) => String(v ?? '');

// The database library's own query type is too deep for TypeScript to follow through a
// helper, so the helper treats a query as "something you can keep narrowing".
type Query = any;

/** Inside a quoted value in a list of conditions, a backslash must itself be doubled to stay a backslash. */
const inList = (pattern: string) => pattern.replace(/\\/g, '\\\\');

/** Rows of one table where every word is found in any of the given columns. */
async function find(db: SupabaseClient, table: string, columns: string, fields: string[], words: string[], more?: (q: Query) => Query): Promise<{ rows: Row[]; failed: boolean }> {
	let q: Query = db.from(table).select(columns);
	for (const w of words) {
		const p = likePattern(w);
		q = fields.length === 1 ? q.ilike(fields[0], p) : q.or(fields.map((f) => `${f}.ilike."${inList(p)}"`).join(','));
	}
	if (more) q = more(q);
	const { data, error } = await q.limit(SEARCH_PER_GROUP);
	return { rows: (data ?? []) as Row[], failed: !!error };
}

/** Everything of yours that matches, in groups. `couldNotLoad` names any group that failed to read. */
export async function searchAll(db: SupabaseClient, query: string): Promise<{ groups: SearchGroup[]; couldNotLoad: string[] }> {
	const words = searchWords(query);
	if (!words.length) return { groups: [], couldNotLoad: [] };
	const failed: string[] = [];
	const group = async (key: string, label: string, read: Promise<{ rows: Row[]; failed: boolean }>, hit: (r: Row) => SearchHit): Promise<SearchGroup> => {
		const r = await read;
		if (r.failed) failed.push(label.toLowerCase());
		return { key, label, hits: r.rows.map(hit) };
	};

	// Invoices are found by their number or notes, or by the client's name.
	// Today's date decides where a task is (the day plan, the Dump, the board); your accounts say
	// which side of Money a bill or a transaction belongs to.
	const [clients, today, accountsRead] = await Promise.all([
		find(db, 'clients', 'id, name', ['name'], words),
		todayFor(db),
		db.from('money_accounts').select('id, name, area, parent_id, currency')
	]);
	const accounts = (accountsRead.data ?? []) as { id: string; name: string; area: string; parent_id: string | null; currency: string | null }[];
	const accountOf = (id: unknown) => accounts.find((a) => a.id === id);
	// The words as they were looked for: the Sort list a transaction opens is filtered to these, so the row is always in it.
	const lookedFor = wordsAsSearched(query);
	const clientIds = clients.rows.map((c) => text(c.id));
	const invoiceNote = (i: Row) => [text((i.client as Row | null)?.name), text(i.status), i.due_date ? `due ${shortDate(text(i.due_date))}` : ''].filter(Boolean).join(' · ');
	const invoicesByClient = clientIds.length
		? db.from('invoices').select('id, number, status, due_date, client:clients(name)').in('client_id', clientIds).order('issue_date', { ascending: false }).limit(SEARCH_PER_GROUP).then((r) => ({ rows: (r.data ?? []) as unknown as Row[], failed: !!r.error }))
		: Promise.resolve({ rows: [] as Row[], failed: false });

	const groups = await Promise.all([
		group('tasks', 'Tasks', find(db, 'tasks', 'id, title, done_at, due_date, planned_for, sprint_week, waiting_on, someday', ['title'], words, (q) => q.is('deleted_at', null).order('done_at', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false })), (t) => ({
			title: text(t.title),
			note: t.done_at ? 'done' : t.due_date ? `due ${shortDate(text(t.due_date))}` : t.planned_for ? `planned ${shortDate(text(t.planned_for))}` : '',
			href: taskHome(t as unknown as TaskPlace, today)
		})),
		group('events', 'Calendar', find(db, 'events', 'id, title, day, starts', ['title'], words, (q) => q.is('deleted_at', null).order('day', { ascending: false })), (e) => ({
			title: text(e.title),
			note: `${shortDate(text(e.day))}${e.starts ? ` · ${text(e.starts).slice(0, 5)}` : ''}`,
			href: eventHome({ id: text(e.id), day: text(e.day) })
		})),
		group('habits', 'Habits', find(db, 'habits', 'id, name, active', ['name'], words, (q) => q.order('name')), (h) => ({ title: text(h.name), note: h.active ? '' : 'switched off', href: habitHome({ id: text(h.id), active: !!h.active }) })),
		group('goals', 'Goals', find(db, 'goals', 'id, title, achieved_at, dropped_at, target_date', ['title'], words, (q) => q.order('created_at', { ascending: false })), (g) => ({
			title: text(g.title),
			note: g.achieved_at ? 'reached' : g.dropped_at ? 'let go' : g.target_date ? `by ${shortDate(text(g.target_date))}` : '',
			href: goalHome({ id: text(g.id) })
		})),
		group('recipes', 'Recipes', find(db, 'recipes', 'id, title, minutes', ['title'], words, (q) => q.order('title')), (r) => ({ title: text(r.title), note: r.minutes ? `${text(r.minutes)} min` : '', href: `/food/recipes/${text(r.id)}` })),
		group('pantry', 'Pantry', find(db, 'pantry_items', 'id, name, aisle', ['name'], words, (q) => q.order('name')), (p) => ({ title: text(p.name), note: text(p.aisle), href: pantryHome({ id: text(p.id), aisle: p.aisle }) })),
		group('shopping', 'Shopping list', find(db, 'shopping_items', 'id, name, amount, aisle', ['name'], words, (q) => q.is('bought_at', null).order('created_at')), (s) => ({ title: text(s.name), note: text(s.amount), href: shoppingHome({ id: text(s.id), aisle: s.aisle }) })),
		(async (): Promise<SearchGroup> => {
			const [direct, byClient] = await Promise.all([find(db, 'invoices', 'id, number, status, due_date, client:clients(name)', ['number', 'notes'], words, (q) => q.order('issue_date', { ascending: false })), invoicesByClient]);
			if (direct.failed || byClient.failed || clients.failed) failed.push('invoices');
			const seen = new Set<string>();
			const rows = [...direct.rows, ...byClient.rows].filter((i) => !seen.has(text(i.id)) && seen.add(text(i.id))).slice(0, SEARCH_PER_GROUP);
			return { key: 'invoices', label: 'Invoices', hits: rows.map((i) => ({ title: `Invoice ${text(i.number)}`, note: invoiceNote(i), href: `/invoices/${text(i.id)}` })) };
		})(),
		group('bills', 'Bills', find(db, 'bills', 'id, name, payee, next_due, account_id', ['name', 'payee'], words, (q) => q.order('name')), (b) => ({
			title: text(b.name),
			note: b.next_due ? `next due ${shortDate(text(b.next_due))}` : '',
			href: billHome({ id: text(b.id) }, sideOfAccount(b.account_id as string | null, accounts))
		})),
		group('budget', 'Budget lines', find(db, 'budget_lines', 'id, item, category, area', ['item', 'category', 'notes'], words, (q) => q.order('item')), (l) => ({
			title: text(l.item),
			note: [text(l.category), text(l.area)].filter(Boolean).join(' · '),
			href: budgetLineHome({ id: text(l.id) }, l.area === 'business' ? 'business' : 'personal')
		})),
		// Bank transactions (batch Y-1), newest first, by the bank's words or the category. Only as far
		// back as the Sort page reads, so a result is always there to land on. The bank's words are
		// data: shown as they are, never acted on, and flagged when they read like an instruction.
		group(
			'transactions',
			'Transactions',
			find(db, 'transactions', 'id, account_id, posted_on, amount_cents, description, category, kind', ['description', 'category'], words, (q) => q.gte('posted_on', addDays(today, -HISTORY_DAYS)).order('posted_on', { ascending: false }).order('id')),
			(t) => {
				const account = accountOf(t.account_id);
				const sorted = t.kind === 'transfer' ? 'between your own accounts' : text(t.category) || 'not sorted yet';
				return {
					title: text(t.description) || '(no description)',
					note: [shortDate(text(t.posted_on)), formatIn(Number(t.amount_cents), account?.currency ?? 'AUD'), sorted, text(account?.name)].filter(Boolean).join(' · '),
					href: transactionHome({ id: text(t.id) }, sideOfAccount(t.account_id as string | null, accounts), lookedFor),
					...(looksLikeInstructions(text(t.description)) ? { flagged: true } : {})
				};
			}
		)
	]);
	if (accountsRead.error) failed.push('accounts');
	return { groups: groups.filter((g) => g.hits.length), couldNotLoad: failed };
}
