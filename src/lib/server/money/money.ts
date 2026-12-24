// The Money section on the server (batch D-1, Dave's plan v2, 9 Dec 2026).
// Every read and write uses the signed-in person's own Supabase client, so row-level
// security keeps each person to their own rows. Nothing here moves money: the app only
// records and shows it (AUD 0 autonomous spending, CLAUDE.md §5).
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	PRESET_BRACKETS,
	SHOP_BATCH_MAX,
	SHOWN_MAX,
	STARTER_ACCOUNTS,
	bankProblems,
	billsDue,
	feedProblem,
	nextPayday,
	safeToSpend,
	type Bill,
	TRANSFER_DAYS,
	bracketsLookRight,
	findTransfers,
	financialYear,
	isAccountJob,
	isArea,
	isFlow,
	isFrequency,
	isLineFrequency,
	keysForImport,
	parseMoney,
	ruleFor,
	ruleMatches,
	sortingRules,
	transferByRule,
	formatIn,
	isIncomeType,
	SOCIAL_SECURITY_PCT_DEFAULT,
	SOCIAL_SECURITY_PCT_MAX,
	splitsAddUp,
	type Bracket,
	type Frequency,
	type LineFrequency,
	type Rule,
	type Tx
} from '../../money.ts';
import { SUPER_PCT_MAX } from '../../tax-set-aside.ts';
import { UUID, isIsoDate } from '../../checks.ts';
import { addDays } from '../../recurrence.ts';
import { formId, formText } from '../form-action.ts';
import { no, ok, type Result } from '../result.ts';
import type { Tracker } from '../load.ts';
import { writeLog } from '../safety/shared.ts';
import { looksLikeInstructions } from '../ai/dump-sorter.ts';

type Db = SupabaseClient;

export interface AccountRow {
	id: string;
	name: string;
	nickname: string;
	/** Three-letter code. Money in anything but AUD is shown in its own currency and left out of the totals. */
	currency: string;
	bank: string;
	job: string;
	area: 'personal' | 'business';
	buffer_cents: number;
	balance_cents: number | null;
	balance_at: string | null;
	balance_from: string;
	source_ref: string | null;
	position: number;
	/** The main account this is a pocket of (Wise ZAR inside Wise), or null for a main account. Batch D-4. */
	parent_id: string | null;
	/** When the account was added (batch X-1: cash taken out is offered as "for my wallet" from the day a cash account exists). */
	created_at?: string;
}
export interface LineRow {
	id: string;
	area: 'personal' | 'business';
	flow: 'income' | 'expense' | 'transfer';
	category: string;
	item: string;
	amount_cents: number;
	/** How often; 'once' is a one-off cost on a date (batch X-1; budget lines only, never bills). */
	frequency: LineFrequency;
	essential: boolean;
	account_id: string | null;
	notes: string;
	position: number;
	/** When a quarterly, yearly or one-off cost falls due (batch X-1; null = no date yet). */
	next_due?: string | null;
	/** When the line was added (batch X-2: a one-off cost is saved up for from then). */
	created_at?: string;
}
/** A saved place in the category nesting (batch X-2): a category, and the one it sits under. */
export interface CategoryRow {
	id: string;
	name: string;
	parent_id: string | null;
}
export interface BillRow {
	id: string;
	name: string;
	payee: string;
	match: string;
	account_id: string | null;
	frequency: Frequency;
	amount_cents: number;
	next_due: string | null;
	active: boolean;
	variable: boolean;
	budget_line_id: string | null;
	/** "Keep mine": the real payment amount you've already seen and chosen not to copy (batch P-2). */
	kept_amount_cents: number | null;
	/** When the bill was added to the app. */
	created_at?: string;
}
export interface TxRow extends Tx {
	/** The rule that sorted it (null: sorted by hand, or not sorted). */
	rule_id?: string | null;
	source: string;
	pending: boolean;
	flagged: boolean;
	/** The other half of a move between your own accounts, when the app found both (batch X-1 reads it). */
	transfer_pair?: string | null;
}
export interface MoneySettings {
	allowance_cents: number;
	set_aside_cents: number;
	tax_buffer_pct: number;
	medicare: boolean;
	/** Super you put aside each month, to pay in one go before 30 June (batch N-0). */
	super_monthly_cents: number;
	/** Super as a percent of each invoice payment (batch R-1); 0 = off, and the monthly amount is used. */
	super_pct: number;
	/** Is super kept in the tax account too? (batch R-1, for the tax account check) */
	super_in_tax_account: boolean;
	/** What was already in the tax account for earlier years (batch R-1). */
	tax_opening_cents: number;
	/** The percent Centrelink takes out for tax before paying you (batch U-1). */
	social_security_withheld_pct: number;
}
export const DEFAULT_SETTINGS: MoneySettings = { allowance_cents: 0, set_aside_cents: 0, tax_buffer_pct: 10, medicare: true, super_monthly_cents: 0, super_pct: 0, super_in_tax_account: true, tax_opening_cents: 0, social_security_withheld_pct: SOCIAL_SECURITY_PCT_DEFAULT };
/** Highest monthly super amount the app accepts ($10,000; matches the database check). */
export const SUPER_MONTHLY_MAX_CENTS = 1_000_000;

const ACCOUNT_COLS = 'id, name, nickname, currency, bank, job, area, buffer_cents, balance_cents, balance_at, balance_from, source_ref, position, parent_id, created_at';
const LINE_COLS = 'id, area, flow, category, item, amount_cents, frequency, essential, account_id, notes, position, next_due, created_at';
const BILL_COLS = 'id, name, payee, match, account_id, frequency, amount_cents, next_due, active, variable, budget_line_id, kept_amount_cents, created_at';
const TX_COLS = 'id, account_id, posted_on, amount_cents, description, category, kind, kind_by_hand, income_type, rule_id, source, pending, transfer_pair';

/** How far back the Money screens read transactions (a little over a year, for the quarterly comparison). */
export const HISTORY_DAYS = 400;

/**
 * How many transactions still need sorting, for the quiet number beside Money in the menu (batch
 * Z-1, 24 Dec 2026). It is the number the Sort door shows on Money's own screens: the newest
 * SHOWN_MAX since HISTORY_DAYS ago, by the rule in needsSorting (a category is never empty in the
 * database unless it is still to sort, and a kind is always there). The database counts them, so
 * no transaction is read on every page; it goes through your own sign-in, so the database's
 * per-person rules apply. Null when it could not be counted: the menu then shows nothing rather
 * than a wrong number.
 */
export async function countToSort(db: Db, today: string): Promise<number | null> {
	const from = addDays(today, -HISTORY_DAYS);
	const waiting = () => db.from('transactions').select('id', { count: 'exact', head: true }).gte('posted_on', from).eq('category', '').neq('kind', 'transfer');
	const [edge, all] = await Promise.all([
		// The last transaction the screens list, when there are more than they list.
		db.from('transactions').select('posted_on, id').gte('posted_on', from).order('posted_on', { ascending: false }).order('id').range(SHOWN_MAX - 1, SHOWN_MAX - 1),
		waiting()
	]);
	if (edge.error || all.error) return null;
	const last = edge.data?.[0] as { posted_on: string; id: string } | undefined;
	if (!last) return all.count ?? null;
	if (!isIsoDate(last.posted_on) || !UUID.test(last.id)) return null;
	const listed = await waiting().or(`posted_on.gt.${last.posted_on},and(posted_on.eq.${last.posted_on},id.lte.${last.id})`);
	return listed.error ? null : (listed.count ?? null);
}

// ---- loading ------------------------------------------------------------------------------

/** First visit: your five accounts as editable suggestions (no balances), and default settings. */
export async function ensureStarter(db: Db): Promise<void> {
	const { count, error } = await db.from('money_accounts').select('id', { count: 'exact', head: true });
	if (!error && count === 0) {
		await db.from('money_accounts').insert(STARTER_ACCOUNTS.map((a, i) => ({ ...a, position: i })));
	}
	await db.from('money_settings').upsert({}, { onConflict: 'user_id', ignoreDuplicates: true });
}

export async function loadAccounts(db: Db, track?: Tracker): Promise<AccountRow[]> {
	const r = await db.from('money_accounts').select(ACCOUNT_COLS).order('position').order('created_at');
	return (track ? track.rows(r, 'accounts') : (r.data ?? [])) as AccountRow[];
}
export async function loadLines(db: Db, track?: Tracker): Promise<LineRow[]> {
	const r = await db.from('budget_lines').select(LINE_COLS).order('area').order('flow').order('position').order('created_at');
	return (track ? track.rows(r, 'budget lines') : (r.data ?? [])) as LineRow[];
}
/** Sub-categories (batch X-2): which category sits under which. Transactions keep the category they have. */
export async function loadCategories(db: Db, track?: Tracker): Promise<CategoryRow[]> {
	const r = await db.from('money_categories').select('id, name, parent_id').order('name');
	return (track ? track.rows(r, 'sub-categories') : (r.data ?? [])) as CategoryRow[];
}
export async function loadBills(db: Db, track?: Tracker): Promise<BillRow[]> {
	const r = await db.from('bills').select(BILL_COLS).order('name');
	return (track ? track.rows(r, 'bills') : (r.data ?? [])) as BillRow[];
}
export async function loadSettings(db: Db): Promise<MoneySettings> {
	const { data } = await db.from('money_settings').select('allowance_cents, set_aside_cents, tax_buffer_pct, medicare, super_monthly_cents, super_pct, super_in_tax_account, tax_opening_cents, social_security_withheld_pct').maybeSingle();
	return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
}
export async function loadRules(db: Db): Promise<(Rule & { id: string })[]> {
	const { data } = await db.from('money_rules').select('id, match, category, income_type, as_transfer').order('match');
	return (data ?? []) as (Rule & { id: string })[];
}

/** How often the feed is read: once a day. */
export const SYNC_EVERY_HOURS = 20;
/** A read that left accounts unread may run again after this long (opening the app continues it). */
export const CONTINUE_AFTER_MS = 3 * 60_000;

/** Linked accounts whose transactions haven't been read in the last day (a read ran out of time). */
export async function readsWaiting(db: Db, now = Date.now()): Promise<number> {
	const since = new Date(now - SYNC_EVERY_HOURS * 3_600_000).toISOString();
	const { count } = await db.from('money_accounts').select('id', { count: 'exact', head: true }).not('source_ref', 'is', null).or(`bank_read_at.is.null,bank_read_at.lt.${since}`);
	return count ?? 0;
}

/** Due: a day since the last read, or a read left accounts unread and a few minutes have passed. */
export async function syncIsDue(db: Db, c: { approved_at: string | null; last_sync_at: string | null; last_result?: string } | null, now = Date.now()): Promise<boolean> {
	if (!c?.approved_at) return false;
	if (!c.last_sync_at) return true;
	const age = now - Date.parse(c.last_sync_at);
	if (age > SYNC_EVERY_HOURS * 3_600_000) return true;
	if (age < CONTINUE_AFTER_MS || c.last_result?.startsWith('Problem')) return false;
	return (await readsWaiting(db, now)) > 0;
}

/**
 * A quick look for Today and the evening review: safe to spend (only once a spending
 * balance exists) and the bills due tomorrow. Reads only; quietly empty if anything fails.
 */
export async function moneyGlance(
	db: Db,
	today: string,
	now = Date.now()
): Promise<{ safeCents: number | null; payday: string | null; billsTomorrow: { name: string; cents: number }[]; feedProblem: string | null; bankFixes: string[]; syncDue: boolean }> {
	const [accounts, bills, settings, pay, conn] = await Promise.all([
		loadAccounts(db),
		loadBills(db),
		loadSettings(db),
		db.from('profiles').select('pay_cycle, pay_anchor').maybeSingle(),
		db.from('bank_connections').select('approved_at, last_sync_at, last_result, found').maybeSingle()
	]);
	const c = conn.data as { approved_at: string | null; last_sync_at: string | null; last_result: string; found?: Parameters<typeof bankProblems>[0] } | null;
	// Batch V-1: banks you can fix yourself (a new sign-in) get a quiet line on Today.
	const bankFixes = c?.approved_at ? bankProblems(c.found, now).filter((p) => p.fixable).map((p) => p.line) : [];
	// The daily read is also started from Today, so a feed that's quietly stopped gets noticed
	// (and a read that ran out of time carries on).
	const syncDue = await syncIsDue(db, c, now);
	const payday = nextPayday(pay.data?.pay_cycle ?? 'fortnightly', pay.data?.pay_anchor ?? null, today);
	const safe = safeToSpend(accounts.find((a) => a.job === 'spending') ?? null, bills as Bill[], payday, today, settings.set_aside_cents);
	const tomorrow = addDays(today, 1);
	return { safeCents: safe.cents, payday, billsTomorrow: billsDue(bills as Bill[], tomorrow, tomorrow).map((d) => ({ name: d.bill.name, cents: d.bill.amount_cents })), feedProblem: feedProblem(c, now), bankFixes, syncDue };
}

/** Transactions since `from`, each with its splits. Descriptions that look like instructions are flagged (never obeyed). */
export async function loadTransactions(db: Db, from: string, track?: Tracker): Promise<TxRow[]> {
	const out: TxRow[] = [];
	for (let page = 0; page < 10; page++) {
		const r = await db.from('transactions').select(TX_COLS).gte('posted_on', from).order('posted_on', { ascending: false }).order('id').range(page * 1000, page * 1000 + 999);
		const rows = (track ? track.rows(r, 'transactions') : (r.data ?? [])) as TxRow[];
		out.push(...rows);
		if (rows.length < 1000) break;
	}
	const splits = await db.from('transaction_splits').select('transaction_id, category, amount_cents');
	const by = new Map<string, { category: string; amount_cents: number }[]>();
	for (const s of splits.data ?? []) by.set(s.transaction_id, [...(by.get(s.transaction_id) ?? []), { category: s.category, amount_cents: Number(s.amount_cents) }]);
	return out.map((t) => ({ ...t, amount_cents: Number(t.amount_cents), splits: by.get(t.id) ?? [], flagged: looksLikeInstructions(t.description) }));
}

export interface BracketSet {
	id: string | null;
	fy: number;
	rows: Bracket[];
	source_url: string;
	source_date: string;
	origin: 'preset' | 'ai';
}

/** This financial year's brackets: the ones you approved, otherwise the preset from the ATO page. */
export async function loadBrackets(db: Db, today: string): Promise<{ active: BracketSet; pending: BracketSet | null }> {
	const fy = financialYear(today);
	const { data } = await db.from('tax_brackets').select('id, fy, rows, source_url, source_date, origin, status').eq('fy', fy).in('status', ['active', 'pending']).order('created_at', { ascending: false });
	const pick = (s: string) => (data ?? []).find((r) => r.status === s && bracketsLookRight(r.rows)) as BracketSet | undefined;
	const preset: BracketSet | null = PRESET_BRACKETS.fy === fy ? { id: null, fy, rows: [...PRESET_BRACKETS.rows], source_url: PRESET_BRACKETS.source_url, source_date: PRESET_BRACKETS.source_date, origin: 'preset' } : null;
	const active = pick('active') ?? preset ?? { id: null, fy, rows: [...PRESET_BRACKETS.rows], source_url: PRESET_BRACKETS.source_url, source_date: `${PRESET_BRACKETS.source_date} (for an earlier year: tap “Refresh brackets”)`, origin: 'preset' as const };
	return { active, pending: pick('pending') ?? null };
}

// ---- accounts -----------------------------------------------------------------------------

/** Typed money that may be blank ("" → null). */
const optMoney = (raw: FormDataEntryValue | null): number | null | 'bad' => {
	const s = String(raw ?? '').trim();
	if (!s) return null;
	const neg = s.startsWith('-');
	const c = parseMoney(neg ? s.slice(1) : s);
	return c === null ? 'bad' : neg ? -c : c;
};

/** Is this an account that is already cash, sent back with the count it already has? (See saveAccount.) */
async function sameCashCount(db: Db, id: string, bal: number | null): Promise<boolean> {
	if (!UUID.test(id)) return false;
	const { data } = await db.from('money_accounts').select('job, balance_cents').eq('id', id).maybeSingle();
	return data?.job === 'cash' && (data.balance_cents === null ? null : Number(data.balance_cents)) === bal;
}

/** Is this account linked to the bank feed? (See saveAccount.) */
async function readByBank(db: Db, id: string): Promise<boolean> {
	if (!UUID.test(id)) return false;
	const { data } = await db.from('money_accounts').select('source_ref').eq('id', id).maybeSingle();
	return !!data?.source_ref;
}

export async function saveAccount(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const name = formText(f, 'name', 60);
	const job = String(f.get('job') ?? 'other');
	const area = String(f.get('area') ?? 'personal');
	if (!name) return no('Give the account a name.');
	if (!isAccountJob(job) || !isArea(area)) return no('Pick the account’s job.');
	// Batch X-1: cash is typed by you. An account your bank reads can't be one: the bank's balance would overwrite your count.
	if (job === 'cash' && (await readByBank(db, id))) return no('Your bank reads this account, so it can’t be Cash. Cash is money in your hand: add a cash account on the Money dashboard.');
	const buffer = optMoney(f.get('buffer'));
	if (buffer === 'bad' || (buffer !== null && buffer < 0)) return no('The minimum buffer doesn’t look like an amount.');
	const nickname = formText(f, 'nickname', 40);
	const currency = formText(f, 'currency', 3).toUpperCase() || 'AUD';
	if (!/^[A-Z]{3}$/.test(currency)) return no('The currency should be a three-letter code, like AUD or USD.');
	const row: Record<string, unknown> = { name, nickname, currency, bank: formText(f, 'bank', 40), job, area, buffer_cents: buffer ?? 0 };
	if (f.has('balance')) {
		const bal = optMoney(f.get('balance'));
		if (bal === 'bad') return no('The balance doesn’t look like an amount.');
		// Batch X-1: a cash account's balance is your last count, and the moment it was typed is
		// what the running figure is counted from. Saving the account again with the same figure
		// (a new nickname, say) is not a fresh count: stamping it "now" would forget the cash spent since.
		if (!(await sameCashCount(db, id, bal))) {
			row.balance_cents = bal;
			row.balance_at = bal === null ? null : new Date().toISOString();
			row.balance_from = 'typed';
		}
	}
	if (f.has('parent_id')) {
		const parent = String(f.get('parent_id') ?? '');
		const bad = await pocketProblem(db, id, parent);
		if (bad) return no(bad);
		row.parent_id = parent || null;
		// A pocket is personal or business along with its main account.
		if (parent) {
			const { data: p } = await db.from('money_accounts').select('area').eq('id', parent).maybeSingle();
			if (p) row.area = p.area;
		}
	}
	if (id) {
		if (!UUID.test(id)) return no('That account wasn’t found.');
		const { data, error } = await db.from('money_accounts').update(row).eq('id', id).select('id');
		if (error || !data?.length) return no('Could not save that account.');
		// Its pockets follow it to Personal or Business.
		await db.from('money_accounts').update({ area: row.area }).eq('parent_id', id);
		return ok(`Saved ${nickname || name}.`);
	}
	const { error } = await db.from('money_accounts').insert(row);
	return error ? no('Could not add that account.') : ok(`Added ${nickname || name}.`);
}

/**
 * Why an account can't be a pocket of `parent` (empty = make it a main account), or null when fine.
 * One level only: a pocket can't hold pockets, and a main account with pockets can't become one.
 * The database also refuses another person's account (the link must match your own user).
 */
export async function pocketProblem(db: Db, id: string, parent: string): Promise<string | null> {
	if (!parent) return null;
	if (!UUID.test(parent)) return 'Pick the main account it belongs to.';
	if (parent === id) return 'An account can’t be a pocket of itself.';
	const { data: p } = await db.from('money_accounts').select('parent_id').eq('id', parent).maybeSingle();
	if (!p) return 'That main account wasn’t found.';
	if (p.parent_id) return 'That account is itself a pocket. Pick a main account.';
	if (id) {
		const { count } = await db.from('money_accounts').select('id', { count: 'exact', head: true }).eq('parent_id', id);
		if (count) return 'This account has pockets of its own, so it can’t go inside another one. Move its pockets first.';
	}
	return null;
}

/** Removing an account removes its transactions too, so it needs typing its name (a second step). */
export async function deleteAccount(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	if (!UUID.test(id)) return no('That account wasn’t found.');
	const { data: acc } = await db.from('money_accounts').select('name').eq('id', id).maybeSingle();
	if (!acc) return no('That account wasn’t found.');
	if (formText(f, 'confirm', 60).toLowerCase() !== acc.name.toLowerCase()) return no(`To remove it and its transactions, type “${acc.name}” in the box.`);
	// Its pockets stay: the database makes them main accounts again (0034, on delete set null).
	const { error } = await db.from('money_accounts').delete().eq('id', id);
	if (error) return no('Could not remove that account.');
	await writeLog(db, { agent: 'you', action: 'money.remove_account', result: 'done', detail: `Removed the account “${acc.name}” and its transactions.` });
	return ok(`Removed ${acc.name}.`);
}

// ---- budget lines ---------------------------------------------------------------------------

/** Checks a budget line from a form; shared by the form and the word dump (batch N-0). */
function lineRow(f: FormData) {
	const item = formText(f, 'item', 80);
	const area = String(f.get('area') ?? '');
	const flow = String(f.get('flow') ?? '');
	const frequency = String(f.get('frequency') ?? '');
	const amount = parseMoney(f.get('amount'));
	const account = String(f.get('account_id') ?? '');
	if (!item) return { problem: 'What is it? (e.g. Rent)' };
	if (!isArea(area) || !isFlow(flow) || !isLineFrequency(frequency)) return { problem: 'Pick personal or business, income or expense, and how often.' };
	if (!amount) return { problem: 'The amount doesn’t look right.' };
	if (account && !UUID.test(account)) return { problem: 'Pick one of your accounts.' };
	// Batch X-1: a one-off cost is a cost on a date, so it needs one, and it is never income.
	// Batch X-2: money marked for savings in one month is a one-off too (a "Transfer" line).
	const due = String(f.get('next_due') ?? '');
	if (due && !isIsoDate(due)) return { problem: 'The due date doesn’t look right.' };
	if (frequency === 'once' && flow === 'income') return { problem: 'A one-off line is for a cost or for savings. For money in, pick how often it comes.' };
	if (frequency === 'once' && !due) return { problem: flow === 'transfer' ? 'A one-off line needs the date it’s for.' : 'A one-off cost needs the date it’s due.' };
	const row: Record<string, unknown> & { item: string } = {
		item,
		area,
		flow,
		frequency,
		amount_cents: amount,
		category: formText(f, 'category', 40),
		essential: f.get('essential') === 'on',
		account_id: account || null,
		notes: formText(f, 'notes', 200)
	};
	// Only a form that has the date field changes the date (the word dump's lines have none).
	if (f.has('next_due')) row.next_due = due || null;
	return { row };
}

export async function saveLine(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const r = lineRow(f);
	if ('problem' in r) return no(r.problem!);
	const row = r.row;
	if (id) {
		if (!UUID.test(id)) return no('That line wasn’t found.');
		const { data, error } = await db.from('budget_lines').update(row).eq('id', id).select('id');
		return error || !data?.length ? no('Could not save that line.') : ok(`Saved ${row.item}.`);
	}
	const { error } = await db.from('budget_lines').insert(row);
	return error ? no('Could not add that line.') : ok(`Added ${row.item}.`);
}

/** The money agent adds a budget line you OK'd from the word dump (records only; undoable). */
export async function addLineAction(db: Db, params: Record<string, unknown>): Promise<{ note: string; id: string }> {
	const f = new FormData();
	for (const k of ['item', 'area', 'flow', 'frequency', 'amount', 'category', 'notes']) if (params[k] !== undefined && params[k] !== null) f.set(k, String(params[k]));
	if (params.essential === true) f.set('essential', 'on');
	const r = lineRow(f);
	if ('problem' in r) throw new Error(r.problem);
	const { data, error } = await db.from('budget_lines').insert(r.row).select('id').single();
	if (error || !data) throw new Error('Could not add that line.');
	return { note: `Added the budget line “${r.row.item}”.`, id: data.id };
}

/** How long the word dump's Undo works: after that, remove a line in Budget yourself. */
export const UNDO_LINE_HOURS = 24;

/**
 * Undo for the word dump: takes back one line it added (your own rows only, and only one made
 * in the last day, so Undo can't reach your older budget lines).
 */
export async function undoLineAction(db: Db, params: Record<string, unknown>, now = Date.now()): Promise<string> {
	const id = String(params.id ?? '');
	if (!UUID.test(id)) throw new Error('That line wasn’t found.');
	const since = new Date(now - UNDO_LINE_HOURS * 3_600_000).toISOString();
	const { data, error } = await db.from('budget_lines').delete().eq('id', id).gte('created_at', since).select('item');
	if (error || !data?.length) throw new Error('That line wasn’t found.');
	return `Took back the budget line “${data[0].item}”.`;
}

export async function deleteLine(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	if (!UUID.test(id)) return no('That line wasn’t found.');
	const { data, error } = await db.from('budget_lines').delete().eq('id', id).select('item');
	return error || !data?.length ? no('Could not remove that line.') : ok(`Removed ${data[0].item}.`);
}

// ---- bills ------------------------------------------------------------------------------------

function billRow(f: FormData): { row: Record<string, unknown> } | { problem: string } {
	const name = formText(f, 'name', 80);
	const frequency = String(f.get('frequency') ?? '');
	const amount = parseMoney(f.get('amount'));
	const account = String(f.get('account_id') ?? '');
	const line = String(f.get('budget_line_id') ?? '');
	const due = String(f.get('next_due') ?? '');
	if (!name) return { problem: 'Give the bill a name.' };
	if (!isFrequency(frequency)) return { problem: 'Pick how often it comes out.' };
	if (!amount) return { problem: 'The amount doesn’t look right.' };
	if ((account && !UUID.test(account)) || (line && !UUID.test(line))) return { problem: 'Pick from the lists.' };
	if (due && !isIsoDate(due)) return { problem: 'The next due date doesn’t look right.' };
	return {
		row: {
			name,
			payee: formText(f, 'payee', 80),
			match: formText(f, 'match', 80).toLowerCase(),
			frequency,
			amount_cents: amount,
			account_id: account || null,
			budget_line_id: line || null,
			next_due: due || null,
			active: f.get('active') !== 'off',
			variable: f.get('variable') === 'on'
		}
	};
}

export async function saveBill(db: Db, f: FormData): Promise<Result> {
	const r = billRow(f);
	if ('problem' in r) return no(r.problem);
	const id = formId(f);
	if (id) {
		if (!UUID.test(id)) return no('That bill wasn’t found.');
		const { data, error } = await db.from('bills').update(r.row).eq('id', id).select('id');
		return error || !data?.length ? no('Could not save that bill.') : ok(`Saved ${r.row.name}.`);
	}
	const { error } = await db.from('bills').insert(r.row);
	return error ? no('Could not add that bill.') : ok(`Added ${r.row.name}.`);
}

export async function deleteBill(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	if (!UUID.test(id)) return no('That bill wasn’t found.');
	const { data, error } = await db.from('bills').delete().eq('id', id).select('name');
	return error || !data?.length ? no('Could not remove that bill.') : ok(`Removed ${data[0].name}.`);
}

/** "Update the bill to $89.99": you pressed it, so the bill takes the real payment's amount (batch P-2). */
export async function setBillAmount(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const cents = Number(f.get('cents'));
	if (!UUID.test(id) || !Number.isInteger(cents) || cents < 1 || cents > 100_000_000_000) return no('That bill wasn’t found.');
	const { data, error } = await db.from('bills').update({ amount_cents: cents, kept_amount_cents: null }).eq('id', id).select('name');
	return error || !data?.length ? no('Could not update that bill.') : ok(`Updated ${data[0].name} to ${formatIn(cents)}.`);
}

/** "Keep mine": remembers the payment amount you've seen, so it isn't mentioned again until a different one arrives. */
export async function keepBillAmount(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const cents = Number(f.get('cents'));
	if (!UUID.test(id) || !Number.isInteger(cents) || cents < 1 || cents > 100_000_000_000) return no('That bill wasn’t found.');
	const { data, error } = await db.from('bills').update({ kept_amount_cents: cents }).eq('id', id).select('name');
	return error || !data?.length ? no('Could not save that.') : ok(`Kept your amount for ${data[0].name}.`);
}

/** "Not a bill": hides a spotted bill for good. */
export async function hideBillSuggestion(db: Db, f: FormData): Promise<Result> {
	const key = formText(f, 'key', 120);
	if (!key) return no('Nothing to hide.');
	const { error } = await db.from('suggestion_dismissals').upsert({ kind: 'bill', key }, { onConflict: 'user_id,kind,key', ignoreDuplicates: true });
	return error ? no('Could not hide that.') : ok('Hidden. It won’t be suggested again.');
}

export async function hiddenBillKeys(db: Db): Promise<string[]> {
	const { data } = await db.from('suggestion_dismissals').select('key').eq('kind', 'bill');
	return (data ?? []).map((r) => r.key);
}

// ---- money agent actions (registered in safety/registry.ts; all in-app and undoable) -----------

const p = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** Put one transaction in a category (empty = back to "To sort"). */
export async function categorise(db: Db, params: Record<string, unknown>): Promise<string> {
	const id = String(params.id ?? '');
	if (!UUID.test(id)) throw new Error('That transaction wasn’t found.');
	const category = p(params.category, 40);
	// Sorting by hand always wins: it detaches the transaction from any rule, so a rule change never moves it.
	const { data, error } = await db.from('transactions').update({ category, rule_id: null }).eq('id', id).select('id');
	if (error || !data?.length) throw new Error('Could not sort that transaction.');
	await db.from('transaction_splits').delete().eq('transaction_id', id);
	return category ? `Put a transaction in ${category}.` : 'Put a transaction back in To sort.';
}

/** The gate's "run one action" (each run is checked, and written to the activity log). */
type RunAction = (action: string, params?: Record<string, unknown>) => Promise<{ status: string; message?: string; reason?: string; id?: string }>;

/** Runs a job over a list a few at a time, so a big group doesn't take one slow request per row in a line. */
async function inChunks<T, R>(items: T[], size: number, job: (item: T) => Promise<R>): Promise<R[]> {
	const out: R[] = [];
	for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(job))));
	return out;
}

/**
 * Batch W-1: file a whole shop's waiting transactions under one category. It is the same
 * "put a transaction in a category" action as one row, run once per row through the gate, so
 * each one is checked (pause switch, own area) and logged. Only rows still waiting are touched,
 * so a second press, or a stale screen, never overwrites something sorted since. With `rule`,
 * the rule is saved first (it sorts what it matches, and Undo this rule puts those back).
 */
export async function categoriseMany(db: Db, run: RunAction, params: Record<string, unknown>): Promise<{ note: string; filed: string[]; ruleId: string | null }> {
	const ids = [...new Set((Array.isArray(params.ids) ? params.ids : []).map(String).filter((id) => UUID.test(id)))].slice(0, SHOP_BATCH_MAX);
	const category = p(params.category, 40);
	if (!ids.length) throw new Error('Nothing to file: those transactions weren’t found.');
	if (!category || category === 'Split') throw new Error('Pick a category first.');
	const waiting = async () => {
		const { data, error } = await db.from('transactions').select('id').in('id', ids).eq('category', '').eq('kind', 'normal');
		if (error) throw new Error('Could not read those transactions.');
		return (data ?? []).map((t) => t.id as string);
	};
	const before = await waiting();
	if (!before.length) throw new Error('Those are already sorted.');
	let ruleId: string | null = null;
	let ruleNote = '';
	const match = p(params.match, 80).toLowerCase();
	if (params.rule === true && match.length >= 2) {
		const r = await run('money.add_rule', { match, category });
		if (r.status !== 'done') throw new Error(r.reason ?? 'Could not save that rule.');
		ruleId = r.id ?? null;
		ruleNote = ` Rule saved for “${match}”.`;
	}
	const left = ruleId ? await waiting() : before;
	const results = await inChunks(left, 6, async (id) => ({ id, r: await run('money.categorise', { id, category }) }));
	const stopped = results.find((x) => x.r.status !== 'done');
	const filed = results.filter((x) => x.r.status === 'done').map((x) => x.id);
	const total = before.length - left.length + filed.length;
	if (stopped && !total) throw new Error(stopped.r.reason ?? 'Could not sort those transactions.');
	return { note: `Put ${plural(total, 'transaction')} in ${category}.${ruleNote}${stopped ? ` ${results.length - filed.length} couldn’t be sorted: ${stopped.r.reason ?? 'try again'}.` : ''}`, filed, ruleId };
}

/** Undo for "file all": puts those transactions back in To sort, one logged action each. */
export async function undoCategoriseMany(run: RunAction, params: Record<string, unknown>): Promise<string> {
	const ids = [...new Set((Array.isArray(params.ids) ? params.ids : []).map(String).filter((id) => UUID.test(id)))].slice(0, SHOP_BATCH_MAX);
	if (!ids.length) throw new Error('Nothing to undo.');
	const results = await inChunks(ids, 6, (id) => run('money.categorise', { id, category: '' }));
	const done = results.filter((r) => r.status === 'done').length;
	if (!done) throw new Error(results[0]?.reason ?? 'Could not undo that.');
	return `Put ${plural(done, 'transaction')} back in To sort.`;
}

/** Mark (or unmark) a transaction as a transfer between your own accounts, by hand. */
export async function setTransfer(db: Db, params: Record<string, unknown>): Promise<string> {
	const id = String(params.id ?? '');
	if (!UUID.test(id)) throw new Error('That transaction wasn’t found.');
	const on = params.on === true;
	const { data, error } = await db.from('transactions').update({ kind: on ? 'transfer' : 'normal', kind_by_hand: true, transfer_pair: null }).eq('id', id).select('id');
	if (error || !data?.length) throw new Error('Could not change that transaction.');
	return on ? 'Marked a transaction as a transfer (not spending).' : 'Marked a transaction as not a transfer.';
}

/** Tag income as employee wages (tax already withheld), sole trader (set some aside), social security (some tax already taken) or other. */
export async function setIncomeType(db: Db, params: Record<string, unknown>): Promise<string> {
	const id = String(params.id ?? '');
	const type = isIncomeType(params.type) ? params.type : null;
	if (!UUID.test(id)) throw new Error('That transaction wasn’t found.');
	const { data, error } = await db.from('transactions').update({ income_type: type }).eq('id', id).gt('amount_cents', 0).select('id');
	if (error || !data?.length) throw new Error('Only money coming in can be tagged as income.');
	return type === 'employee' ? 'Tagged income as employee wages.' : type === 'sole_trader' ? 'Tagged income as sole trader income.' : type === 'other' ? 'Tagged income as other (not taxed, nothing set aside).' : type === 'social_security' ? 'Tagged income as social security (counts toward your tax at its before-tax amount).' : 'Removed an income tag.';
}

/** Split one transaction across categories. The parts must add up exactly. */
export async function splitTransaction(db: Db, params: Record<string, unknown>): Promise<string> {
	const id = String(params.id ?? '');
	if (!UUID.test(id)) throw new Error('That transaction wasn’t found.');
	const { data: t } = await db.from('transactions').select('amount_cents').eq('id', id).maybeSingle();
	if (!t) throw new Error('That transaction wasn’t found.');
	const total = Number(t.amount_cents);
	const parts = (Array.isArray(params.parts) ? params.parts : [])
		.slice(0, 10)
		.map((x) => ({ category: p((x as Record<string, unknown>)?.category, 40), amount_cents: Number((x as Record<string, unknown>)?.amount_cents) }))
		.filter((x) => x.category && Number.isInteger(x.amount_cents) && x.amount_cents !== 0)
		.map((x) => ({ ...x, amount_cents: Math.sign(total) * Math.abs(x.amount_cents) }));
	if (!splitsAddUp(total, parts)) throw new Error('The parts need to add up to the whole amount, across 2 or more categories.');
	await db.from('transaction_splits').delete().eq('transaction_id', id);
	const { error } = await db.from('transaction_splits').insert(parts.map((x) => ({ ...x, transaction_id: id })));
	if (error) throw new Error('Could not save the split.');
	// A split is your own sorting: it leaves any rule, so a rule change never undoes it.
	await db.from('transactions').update({ category: 'Split', rule_id: null }).eq('id', id);
	return `Split a transaction across ${parts.length} categories.`;
}

const incomeWords = (t: string | null | undefined) => (t === 'employee' ? 'employee income' : t === 'sole_trader' ? 'sole trader income' : t === 'other' ? 'other income' : t === 'social_security' ? 'social security income' : '');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Save a category rule ("woolworths" → Food). Saving the same words again CHANGES that rule (never
 * a second one), and moves every transaction the old rule had sorted. Then sorts whatever is
 * still waiting. Returns the rule's id so the screen can offer Undo.
 */
export async function addRule(db: Db, params: Record<string, unknown>): Promise<{ note: string; id: string }> {
	const match = p(params.match, 80).toLowerCase();
	const category = p(params.category, 40);
	const income_type = isIncomeType(params.income_type) ? params.income_type : null;
	if (params.as_transfer === true) return addTransferRule(db, match);
	if (match.length < 2 || (!category && !income_type)) throw new Error('A rule needs some words to match and a category.');
	const { data: old } = await db.from('money_rules').select('id, category, income_type').eq('match', match).maybeSingle();
	if (old) {
		const moved = await changeRule(db, old.id, old.category, old.income_type, category, income_type);
		const n = await applyRules(db);
		return { id: old.id, note: `Changed the rule for “${match}” → ${category || incomeWords(income_type)}.${moved + n ? ` ${plural(moved + n, 'transaction')} sorted.` : ''}` };
	}
	const { data, error } = await db.from('money_rules').insert({ match, category, income_type }).select('id').single();
	if (error || !data) throw new Error('Could not save that rule.');
	// The transaction you ticked "Always" on joins the rule too, so changing the rule later moves it.
	const txId = String(params.tx_id ?? '');
	if (UUID.test(txId) && category) await db.from('transactions').update({ rule_id: data.id }).eq('id', txId).eq('category', category);
	const n = await applyRules(db);
	return { id: data.id, note: `Rule saved: “${match}” → ${category || incomeWords(income_type)}.${n ? ` Sorted ${plural(n, 'waiting transaction')}.` : ''}` };
}

/**
 * "That's a transfer, don't count it" (batch P-2): anything with these words is money moving
 * between your own accounts, not spending. Marks what matches now and what arrives later.
 * Never touches a transaction you set by hand. Undo puts them back.
 */
async function addTransferRule(db: Db, match: string): Promise<{ note: string; id: string }> {
	if (match.length < 2) throw new Error('A rule needs some words to match.');
	const { data: old } = await db.from('money_rules').select('id').eq('match', match).maybeSingle();
	const saved = old
		? await db.from('money_rules').update({ as_transfer: true }).eq('id', old.id).select('id').single()
		: await db.from('money_rules').insert({ match, category: '', income_type: null, as_transfer: true }).select('id').single();
	if (saved.error || !saved.data) throw new Error('Could not save that rule.');
	const n = await applyTransferRules(db);
	return { id: saved.data.id, note: `“${match}” now counts as a transfer, not spending.${n ? ` ${plural(n, 'transaction')} changed.` : ''}` };
}

/**
 * Batch X-1: the ids of your cash accounts. Cash is typed in by you, so the app never decides by
 * itself that a cash row is a move between your own accounts: not by matching amounts
 * (linkTransfers) and not by a "counts as a transfer" rule (applyTransferRules). Only you do,
 * with "This was cash for my wallet" or by hand on Sort. Otherwise a cash purchase could be
 * matched with an unrelated amount coming into a bank account, and both would silently drop out
 * of the sums. An account list that can't be read changes nothing: no account is left out.
 */
async function cashAccountIds(db: Db): Promise<string[]> {
	const { data } = await db.from('money_accounts').select('id').eq('job', 'cash');
	return (data ?? []).map((a) => a.id);
}

/** Marks what your "counts as a transfer" rules match. Only transactions not set by hand, and never cash (see cashAccountIds). */
export async function applyTransferRules(db: Db): Promise<number> {
	const rules = (await loadRules(db)).filter((r) => r.as_transfer);
	if (!rules.length) return 0;
	const cash = new Set(await cashAccountIds(db));
	const { data } = await db.from('transactions').select('id, account_id, description').eq('kind', 'normal').eq('kind_by_hand', false).order('posted_on', { ascending: false }).limit(5000);
	const ids = (data ?? []).filter((t) => !cash.has(t.account_id) && transferByRule(t.description, rules)).map((t) => t.id);
	let n = 0;
	for (let i = 0; i < ids.length; i += 200) {
		const { data: done } = await db.from('transactions').update({ kind: 'transfer' }).in('id', ids.slice(i, i + 200)).eq('kind_by_hand', false).select('id');
		n += done?.length ?? 0;
	}
	return n;
}

/**
 * Batch Q-1: what each "counts as a transfer" rule marked, so a wrong rule is easy to spot.
 * The same test Undo uses (transfers not set by hand, not one of a matched pair, that the
 * rule's words match), so the list is exactly what "Undo rule" would put back. Read-only.
 */
export async function markedByTransferRules(db: Db, rules: { id: string; match: string; as_transfer?: boolean | null }[]) {
	const mine = rules.filter((r) => r.as_transfer);
	const out: Record<string, { count: number; rows: { id: string; posted_on: string; amount_cents: number; description: string }[] }> = {};
	if (!mine.length) return out;
	const { data } = await db.from('transactions').select('id, posted_on, amount_cents, description').eq('kind', 'transfer').eq('kind_by_hand', false).is('transfer_pair', null).order('posted_on', { ascending: false }).limit(5000);
	for (const r of mine) {
		const hits = (data ?? []).filter((t) => ruleMatches(t.description, r.match));
		out[r.id] = { count: hits.length, rows: hits.slice(0, 20) };
	}
	return out;
}

/** Puts back what a "counts as a transfer" rule marked: transfers not set by hand, not one of a matched pair, that its words match. */
async function undoTransferRule(db: Db, match: string): Promise<number> {
	const { data } = await db.from('transactions').select('id, description').eq('kind', 'transfer').eq('kind_by_hand', false).is('transfer_pair', null).limit(5000);
	const ids = (data ?? []).filter((t) => ruleMatches(t.description, match)).map((t) => t.id);
	let n = 0;
	for (let i = 0; i < ids.length; i += 200) {
		const { data: done } = await db.from('transactions').update({ kind: 'normal' }).in('id', ids.slice(i, i + 200)).select('id');
		n += done?.length ?? 0;
	}
	return n;
}

/** Moves what a rule sorted to its new category / income type. Only what that rule sorted: hand-sorted ones are never touched. */
async function changeRule(db: Db, id: string, oldCat: string, oldInc: string | null, category: string, income_type: string | null): Promise<number> {
	const { error } = await db.from('money_rules').update({ category, income_type }).eq('id', id);
	if (error) throw new Error('Could not change that rule.');
	let moved = 0;
	if (category !== oldCat) {
		const { data } = await db.from('transactions').update({ category }).eq('rule_id', id).select('id');
		moved += data?.length ?? 0;
	}
	if (income_type !== oldInc && oldInc) {
		// The income it tagged follows too (untagged money in is picked up by applyRules afterwards).
		const tagged = await taggedBy(db, id, oldInc);
		if (tagged.length) await db.from('transactions').update({ income_type }).in('id', tagged);
		moved = Math.max(moved, tagged.length);
	}
	return moved;
}

/** Money in that carries this rule's income tag and that this rule is the one to match (longest match wins). */
async function taggedBy(db: Db, ruleId: string, incomeType: string): Promise<string[]> {
	const rules = sortingRules(await loadRules(db));
	const { data } = await db.from('transactions').select('id, description').eq('income_type', incomeType).gt('amount_cents', 0).limit(5000);
	return (data ?? []).filter((t) => (ruleFor(t.description, rules) as (Rule & { id: string }) | null)?.id === ruleId).map((t) => t.id);
}

/** Change what an existing rule does (its words stay); everything it sorted moves with it. */
export async function editRule(db: Db, params: Record<string, unknown>): Promise<string> {
	const id = String(params.id ?? '');
	if (!UUID.test(id)) throw new Error('That rule wasn’t found.');
	const category = p(params.category, 40);
	const income_type = isIncomeType(params.income_type) ? params.income_type : null;
	if (!category && !income_type) throw new Error('A rule needs a category or an income type.');
	const { data: old } = await db.from('money_rules').select('match, category, income_type').eq('id', id).maybeSingle();
	if (!old) throw new Error('That rule wasn’t found.');
	const moved = await changeRule(db, id, old.category, old.income_type, category, income_type);
	const n = await applyRules(db);
	return `Changed the rule for “${old.match}” → ${category || incomeWords(income_type)}.${moved + n ? ` ${plural(moved + n, 'transaction')} moved or sorted.` : ''}`;
}

/** Undo a rule: removes it and puts what it sorted back in To sort (and takes off the income tag it gave). */
export async function undoRule(db: Db, params: Record<string, unknown>): Promise<string> {
	const id = String(params.id ?? '');
	if (!UUID.test(id)) throw new Error('That rule wasn’t found.');
	const { data: rule } = await db.from('money_rules').select('match, income_type, as_transfer').eq('id', id).maybeSingle();
	if (!rule) throw new Error('That rule wasn’t found.');
	const unmarked = rule.as_transfer ? await undoTransferRule(db, rule.match) : 0;
	const tagged = rule.income_type ? await taggedBy(db, id, rule.income_type) : [];
	const { data: back } = await db.from('transactions').update({ category: '', rule_id: null }).eq('rule_id', id).select('id');
	if (tagged.length) await db.from('transactions').update({ income_type: null }).in('id', tagged);
	const { error } = await db.from('money_rules').delete().eq('id', id);
	if (error) throw new Error('Could not undo that rule.');
	const bits = [back?.length ? `${plural(back.length, 'transaction')} back in To sort` : '', tagged.length ? `${plural(tagged.length, 'income tag')} taken off` : '', unmarked ? `${plural(unmarked, 'transaction')} counted as spending again` : ''].filter(Boolean);
	return `Took back the rule for “${rule.match}”.${bits.length ? ` ${bits.join(', ')}.` : ''}`;
}

/** "Tidy up": runs every rule over everything not sorted by hand. */
export async function tidyUp(db: Db): Promise<string> {
	const n = (await applyRules(db)) + (await applyTransferRules(db));
	return n ? `Tidied up: sorted ${plural(n, 'transaction')} with your rules.` : 'Nothing new to sort: every transaction your rules match is already sorted.';
}

/**
 * Moves everything filed under one category into another (batch N-3, e.g. the old "Fitness"
 * into "Health & Fitness"): transactions, split parts, budget lines and rules. Records only.
 */
export async function moveCategory(db: Db, params: Record<string, unknown>): Promise<string> {
	const from = String(params.from ?? '').trim();
	const to = String(params.to ?? '').trim();
	if (!from || !to || from.length > 40 || to.length > 40) throw new Error('Pick the category to move from and the one to move into.');
	if (from === to) throw new Error('Those are the same category.');
	const counts: number[] = [];
	for (const table of ['transactions', 'transaction_splits', 'budget_lines', 'money_rules'] as const) {
		const { data, error } = await db.from(table).update({ category: to }).eq('category', from).select('id');
		if (error) throw new Error(`Could not move everything from “${from}” (stopped part-way: press it again).`);
		counts.push(data?.length ?? 0);
	}
	const [tx, parts, lines, rules] = counts;
	const nested = await carryNesting(db, from, to);
	if (!tx && !parts && !lines && !rules) return nested ? `Nothing was filed under “${from}”. ${nested}` : `Nothing is filed under “${from}”.`;
	const said = [tx && plural(tx, 'transaction'), parts && plural(parts, 'split part'), lines && plural(lines, 'budget line'), rules && plural(rules, 'rule')].filter(Boolean).join(', ');
	return `Moved ${said} from “${from}” to “${to}”.${nested ? ` ${nested}` : ''}`;
}

/**
 * Batch X-2: a moved category takes its place in the nesting with it. When the name it moves
 * into has no place of its own, it takes this one's (its parent and its sub-categories). When it
 * has, it keeps its own, and this one's sub-categories move under it (or stand by themselves,
 * when it is a sub-category itself: nesting goes one level deep). Only the grouping changes; no
 * transaction does. Says what happened, or '' when there was nothing to carry.
 */
async function carryNesting(db: Db, from: string, to: string): Promise<string> {
	const rows = await loadCategories(db);
	const find = (name: string) => rows.find((r) => r.name.toLowerCase() === name.toLowerCase());
	const old = find(from);
	if (!old) return '';
	const kept = find(to);
	const failed = 'Its sub-category grouping could not be moved: set it again on Setup.';
	if (!kept || kept.id === old.id) return (await db.from('money_categories').update({ name: to }).eq('id', old.id)).error ? failed : 'Its place among your sub-categories moved with it.';
	// The category it moves into was under the one being moved: it comes to the top first.
	if (kept.parent_id === old.id && (await db.from('money_categories').update({ parent_id: null }).eq('id', kept.id)).error) return failed;
	const keptIsSub = !!kept.parent_id && kept.parent_id !== old.id;
	const kids = rows.filter((r) => r.parent_id === old.id && r.id !== kept.id).map((r) => r.id);
	if (kids.length && (await db.from('money_categories').update({ parent_id: keptIsSub ? null : kept.id }).in('id', kids)).error) return failed;
	if ((await db.from('money_categories').delete().eq('id', old.id)).error) return failed;
	if (!kids.length) return '';
	const subs = kids.length === 1 ? 'Its sub-category' : `Its ${kids.length} sub-categories`;
	return keptIsSub ? `${subs} ${kids.length === 1 ? 'stands by itself' : 'stand by themselves'} now.` : `${subs} moved under “${to}”.`;
}

/** Removes a rule but keeps what it sorted (those transactions now count as sorted by hand). */
export async function deleteRule(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	if (!UUID.test(id)) return no('That rule wasn’t found.');
	const { data, error } = await db.from('money_rules').delete().eq('id', id).select('match');
	return error || !data?.length ? no('Could not remove that rule.') : ok(`Removed the rule for “${data[0].match}”. What it sorted stays sorted.`);
}

/**
 * Sorts transactions with your rules. Sorting by hand always wins: only transactions with no
 * category, or ones a rule sorted (rule_id), are touched. A rule-sorted one moves if a longer
 * (more exact) rule now matches it.
 */
export async function applyRules(db: Db): Promise<number> {
	const rules = sortingRules(await loadRules(db));
	if (!rules.length) return 0;
	// Only what a rule may touch: not sorted yet, sorted by a rule, or money in with no income tag.
	const { data } = await db
		.from('transactions')
		.select('id, description, category, income_type, amount_cents, rule_id')
		.or('category.eq.,rule_id.not.is.null,and(income_type.is.null,amount_cents.gt.0)')
		.order('posted_on', { ascending: false })
		.limit(5000);
	let n = 0;
	for (const t of data ?? []) {
		const r = ruleFor(t.description, rules) as (Rule & { id: string }) | null;
		if (!r) continue;
		const change: Record<string, unknown> = {};
		if (!t.category && r.category) {
			change.category = r.category;
			change.rule_id = r.id;
		} else if (t.rule_id && t.rule_id !== r.id && r.category && t.category) {
			change.category = r.category;
			change.rule_id = r.id;
		}
		if (!t.income_type && r.income_type && Number(t.amount_cents) > 0) change.income_type = r.income_type;
		if (!Object.keys(change).length) continue;
		const { error } = await db.from('transactions').update(change).eq('id', t.id);
		if (!error) n++;
	}
	return n;
}

/** Finds transfers between your own accounts among recent transactions and marks both sides. Cash is never matched (see cashAccountIds). */
export async function linkTransfers(db: Db, from: string): Promise<number> {
	const { data } = await db.from('transactions').select('id, account_id, posted_on, amount_cents, description, category, kind, kind_by_hand').gte('posted_on', from).eq('kind', 'normal').eq('kind_by_hand', false).limit(5000);
	const pairs = findTransfers(((data ?? []) as Tx[]).map((t) => ({ ...t, amount_cents: Number(t.amount_cents) })), await cashAccountIds(db));
	for (const [a, b] of pairs) {
		await db.from('transactions').update({ kind: 'transfer', transfer_pair: b }).eq('id', a);
		await db.from('transactions').update({ kind: 'transfer', transfer_pair: a }).eq('id', b);
	}
	return pairs.length;
}

export interface ImportRow {
	posted_on: string;
	amount_cents: number;
	description: string;
	bank_id?: string | null;
	pending?: boolean;
}

/**
 * Adds transactions to one of your accounts. One duplicate check for every source:
 * anything already there (same bank id, or same day + amount + description) is skipped.
 * Then rules sort what they can and transfers are matched.
 */
export async function importRows(db: Db, accountId: string, rows: ImportRow[], source: 'typed' | 'csv' | 'banksync' | 'pretend'): Promise<{ added: number; skipped: number }> {
	if (!UUID.test(accountId)) throw new Error('Pick one of your accounts.');
	const { data: acc } = await db.from('money_accounts').select('id').eq('id', accountId).maybeSingle();
	if (!acc) throw new Error('Pick one of your accounts.');
	const clean = rows
		.filter((r) => isIsoDate(r.posted_on) && Number.isInteger(r.amount_cents) && r.amount_cents !== 0 && Math.abs(r.amount_cents) <= 100_000_000_000)
		.slice(0, 5000)
		.map((r) => ({ ...r, description: String(r.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), bank_id: r.bank_id ? String(r.bank_id).slice(0, 120) : null }));
	const keyed = keysForImport(clean);
	let added = 0;
	for (let i = 0; i < keyed.length; i += 500) {
		const chunk = keyed.slice(i, i + 500).map((r) => ({
			account_id: accountId,
			posted_on: r.posted_on,
			amount_cents: r.amount_cents,
			description: r.description,
			bank_id: r.bank_id,
			dedupe_key: r.dedupe_key,
			pending: r.pending === true,
			source
		}));
		const { data, error } = await db.from('transactions').upsert(chunk, { onConflict: 'user_id,account_id,dedupe_key', ignoreDuplicates: true }).select('id');
		if (error) throw new Error('Could not save the transactions.');
		added += data?.length ?? 0;
	}
	if (added) {
		await applyRules(db);
		await applyTransferRules(db);
		// The other side of a transfer can be up to 3 days earlier than anything in this import.
		const earliest = keyed.reduce((m, r) => (r.posted_on < m ? r.posted_on : m), '9999-12-31');
		await linkTransfers(db, addDays(earliest, -TRANSFER_DAYS));
	}
	return { added, skipped: rows.length - added };
}

/** The money agent's import action: rows already read from a statement file or typed in. */
export async function importAction(db: Db, params: Record<string, unknown>): Promise<string> {
	const rows = (Array.isArray(params.rows) ? params.rows : []) as ImportRow[];
	const source = params.source === 'typed' ? 'typed' : 'csv';
	const r = await importRows(db, String(params.account_id ?? ''), rows, source);
	return `Imported ${r.added} transaction${r.added === 1 ? '' : 's'}${r.skipped ? ` (${r.skipped} already there or unreadable, skipped)` : ''}.`;
}

/** Add a bill you said yes to (from a spotted bill or typed in). */
export async function addBillAction(db: Db, params: Record<string, unknown>): Promise<{ note: string; id?: string }> {
	const f = new FormData();
	for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) f.set(k, String(v));
	const r = billRow(f);
	if ('problem' in r) throw new Error(r.problem);
	const { data, error } = await db.from('bills').insert(r.row).select('id').single();
	if (error || !data) throw new Error('Could not add that bill.');
	return { note: `Added the bill “${r.row.name}”.`, id: data.id };
}

/** Delete a transaction you typed or imported from a file (bank-feed ones come back on the next sync, so they stay). */
export async function deleteTransaction(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	if (!UUID.test(id)) return no('That transaction wasn’t found.');
	const { data, error } = await db.from('transactions').delete().eq('id', id).in('source', ['typed', 'csv']).select('id');
	return error || !data?.length ? no('Only transactions you typed or imported from a file can be removed.') : ok('Removed.');
}

// ---- settings ------------------------------------------------------------------------------------

export async function saveSettings(db: Db, f: FormData): Promise<Result> {
	const allowance = optMoney(f.get('allowance'));
	const setAside = optMoney(f.get('set_aside'));
	const superMonthly = optMoney(f.get('super_monthly'));
	const buffer = Number(f.get('tax_buffer_pct'));
	if (allowance === 'bad' || setAside === 'bad' || (allowance ?? 0) < 0 || (setAside ?? 0) < 0) return no('Those amounts don’t look right.');
	if (superMonthly === 'bad' || (superMonthly ?? 0) < 0 || (superMonthly ?? 0) > SUPER_MONTHLY_MAX_CENTS) return no('Super each month must be between $0 and $10,000.');
	if (![5, 10, 20].includes(buffer)) return no('Pick a safety buffer of 5, 10 or 20%.');
	// Batch R-1: super as a percent of each invoice payment, and the two figures the tax account check uses.
	const superPct = Number(String(f.get('super_pct') ?? '').trim() || 0);
	if (!Number.isInteger(superPct) || superPct < 0 || superPct > SUPER_PCT_MAX) return no(`Super must be a whole number from 0 to ${SUPER_PCT_MAX}%.`);
	const opening = optMoney(f.get('tax_opening'));
	if (opening === 'bad' || (opening ?? 0) < 0) return no('“Already in the tax account” doesn’t look right.');
	// Batch U-1: the percent Centrelink takes out. A form without the field leaves it as it is.
	const ssRaw = f.get('social_security_pct');
	const ssPct = ssRaw === null ? null : Number(String(ssRaw).trim() || 0);
	if (ssPct !== null && (!Number.isInteger(ssPct) || ssPct < 0 || ssPct > SOCIAL_SECURITY_PCT_MAX)) return no(`The tax Centrelink takes out must be a whole number from 0 to ${SOCIAL_SECURITY_PCT_MAX}%.`);
	const { error } = await db
		.from('money_settings')
		.upsert(
			{
				allowance_cents: allowance ?? 0,
				set_aside_cents: setAside ?? 0,
				tax_buffer_pct: buffer,
				medicare: f.get('medicare') === 'on',
				super_monthly_cents: superMonthly ?? 0,
				super_pct: superPct,
				super_in_tax_account: f.get('super_in_tax_account') === 'on',
				tax_opening_cents: opening ?? 0,
				...(ssPct === null ? {} : { social_security_withheld_pct: ssPct })
			},
			{ onConflict: 'user_id' }
		);
	return error ? no('Could not save those settings.') : ok('Saved.');
}

// ---- tax brackets ---------------------------------------------------------------------------------

/** Your OK on fetched brackets: they become this year's, and the old ones are kept as "replaced". */
export async function decideBrackets(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const yes = f.get('decision') === 'approve';
	if (!UUID.test(id)) return no('Those brackets weren’t found.');
	const { data: b } = await db.from('tax_brackets').select('id, fy, rows, status').eq('id', id).maybeSingle();
	if (!b || b.status !== 'pending') return no('Those brackets aren’t waiting for an answer.');
	if (yes && !bracketsLookRight(b.rows)) return no('Those brackets don’t look right, so they can’t be used.');
	if (yes) await db.from('tax_brackets').update({ status: 'replaced', decided_at: new Date().toISOString() }).eq('fy', b.fy).eq('status', 'active');
	const { error } = await db.from('tax_brackets').update({ status: yes ? 'active' : 'rejected', decided_at: new Date().toISOString() }).eq('id', id);
	if (error) return no('Could not save your answer.');
	await writeLog(db, { agent: 'you', action: 'money.brackets', result: yes ? 'confirmed' : 'rejected', detail: yes ? 'You approved new tax brackets. Estimates now use them.' : 'You said no to the fetched tax brackets.' });
	return ok(yes ? 'New brackets in use. Every estimate has been worked out again.' : 'Kept the brackets you had.');
}
