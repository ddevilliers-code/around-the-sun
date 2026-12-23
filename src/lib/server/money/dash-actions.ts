// The Money dashboard's own small actions (batch X-1, Dave's plan of 23 Dec 2026): cash in your
// hand, and the three quick checks that keep the totals honest.
//
// Cash is typed records only: nothing here moves money. Every transaction row goes in through
// actions the money helper already has (money.import, money.categorise, money.set_transfer), so
// each is logged, and the pause switch stops it, like any other. There is NO new action in the
// safety registry (tests/x1.test.ts checks that).
import type { SupabaseClient } from '@supabase/supabase-js';
import { UUID, isIsoDate } from '../../checks.ts';
import { formId, formText } from '../form-action.ts';
import { no, ok, type Result } from '../result.ts';
import { accountLabel, formatMoney, keysForImport, parseMoney } from '../../money.ts';
import { cashExpected, cashRef } from '../../money-month.ts';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE, shortDate, todayIn } from '../../days.ts';

type Db = SupabaseClient;
/** The money helper's gate: every call is checked (pause switch, own area) and logged. */
export type RunAction = (action: string, params?: Record<string, unknown>) => Promise<{ status: string; message?: string; reason?: string; id?: string }>;

const why = (r: { reason?: string }, otherwise: string) => r.reason ?? otherwise;
/** Bank and typed text is tidied the same way the import tidies it, so the row can be found again. */
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 300);
const keyOf = (row: { posted_on: string; amount_cents: number; description: string }) => keysForImport([row])[0].dedupe_key;
/** The words on the row that records a count's difference, and how many such rows one day can hold. */
const GAP_WORDS = 'Cash spent, not recorded';
const GAP_ROWS_A_DAY = 9;

interface CashAccount {
	id: string;
	name: string;
	nickname: string;
	currency: string;
	balance_cents: number | null;
	balance_at: string | null;
}

async function cashAccount(db: Db, id: string): Promise<CashAccount | null> {
	if (!UUID.test(id)) return null;
	const { data } = await db.from('money_accounts').select('id, name, nickname, currency, balance_cents, balance_at').eq('id', id).eq('job', 'cash').maybeSingle();
	return data ? ({ ...data, balance_cents: data.balance_cents === null ? null : Number(data.balance_cents) } as CashAccount) : null;
}

async function clock(db: Db) {
	const { data } = await db.from('profiles').select('time_zone, day_ends_at').maybeSingle();
	const zone = data?.time_zone ?? DEFAULT_TIME_ZONE;
	const end = data?.day_ends_at ?? DEFAULT_DAY_END;
	return { today: todayIn(zone, new Date(), end), dayOf: (iso: string) => todayIn(zone, new Date(iso), end) };
}

/**
 * What should be in your hand for one cash account: the last count, plus and minus the cash rows
 * since (null when it has never been counted). Only rows dated on or after the count day can
 * count, so only those are read. The dashboard and "Count it" both use this one function.
 */
export async function expectedCash(db: Db, acc: { id: string; balance_cents: number | null; balance_at: string | null }, dayOf: (iso: string) => string) {
	if (acc.balance_cents === null || !acc.balance_at) return null;
	const countedOn = dayOf(acc.balance_at);
	const r = await db.from('transactions').select('account_id, posted_on, amount_cents, created_at').eq('account_id', acc.id).gte('posted_on', countedOn).limit(5000);
	if (r.error) return 'unreadable' as const;
	const txs = (r.data ?? []).map((t) => ({ ...t, amount_cents: Number(t.amount_cents) }));
	return cashExpected({ accountId: acc.id, countedCents: acc.balance_cents, countedOn, countedAt: acc.balance_at, txs });
}

/**
 * Adds one typed row to an account through the gate. Says whether it was new, finds it, and
 * reads the category it ended up with (one of your rules may have filed it as it went in), so
 * the message afterwards only says what really happened.
 */
async function addTyped(db: Db, run: RunAction, accountId: string, row: { posted_on: string; amount_cents: number; description: string }): Promise<{ ok: true; id: string | null; created_at: string | null; category: string; added: boolean } | { ok: false; reason: string }> {
	const r = await run('money.import', { account_id: accountId, rows: [row], source: 'typed' });
	if (r.status !== 'done') return { ok: false, reason: why(r, 'Not done.') };
	const { data } = await db.from('transactions').select('id, created_at, category').eq('account_id', accountId).eq('dedupe_key', keyOf(row)).maybeSingle();
	return { ok: true, id: data?.id ?? null, created_at: data?.created_at ?? null, category: data?.category ?? '', added: !(r.message ?? '').includes('Imported 0') };
}

/**
 * "Spent cash": amount, what, category, date. It is "add by hand" into the cash account, then
 * filed under the category you picked (left to sort when you pick none).
 */
export async function spendCash(db: Db, run: RunAction, f: FormData): Promise<Result> {
	const acc = await cashAccount(db, String(f.get('account_id') ?? ''));
	if (!acc) return no('That cash account wasn’t found.');
	const cents = parseMoney(f.get('amount'));
	if (!cents) return no('The amount doesn’t look right.');
	const { today } = await clock(db);
	const on = String(f.get('posted_on') ?? '') || today;
	if (!isIsoDate(on)) return no('The date doesn’t look right.');
	if (on > today) return no('That date hasn’t happened yet.');
	const category = formText(f, 'category', 40);
	if (category === 'Split') return no('Pick one category. To split it, open it on Sort afterwards.');
	const row = { posted_on: on, amount_cents: -cents, description: tidy(formText(f, 'description', 120) || 'Cash') };
	const added = await addTyped(db, run, acc.id, row);
	if (!added.ok) return no(added.reason);
	if (!added.added) return no('That one is already there: same day, amount and words. If it’s a second one, add a word to tell them apart (like “coffee 2”).');
	if (category) {
		const c = added.id ? await run('money.categorise', { id: added.id, category }) : { status: 'lost', reason: 'it couldn’t be found again' };
		if (c.status !== 'done') return ok(`Added ${formatMoney(cents)} of cash spent, but it wasn’t filed under ${category} (${why(c, 'try again on Sort')}). Check it on Sort.`);
		return ok(`Cash spent: ${formatMoney(cents)}, filed under ${category}.`);
	}
	// No category picked: it waits on Sort, unless one of your rules filed it as it went in.
	return ok(`Cash spent: ${formatMoney(cents)}${added.category ? `, filed under ${added.category} by one of your rules` : ', waiting on Sort'}.`);
}

/**
 * "Count it": you type what's in your hand. The app's own figure is your last count, plus and
 * minus the cash rows since. The gap is worked out here, never taken from the page. With
 * "record the difference" ticked and less in your hand than expected, the difference goes in as
 * cash spent, left to sort. More than expected only gets a message: the app doesn't make up income.
 * Either way your count becomes the new starting figure. A difference is never dropped and never
 * doubled: a second count the same day that is short by the same amount gets a row of its own,
 * and the same press arriving twice adds one row, not two.
 */
export async function countCash(db: Db, run: RunAction, f: FormData): Promise<Result> {
	const acc = await cashAccount(db, String(f.get('account_id') ?? ''));
	if (!acc) return no('That cash account wasn’t found.');
	const counted = parseMoney(f.get('amount'));
	if (counted === null) return no('Type what’s in your hand, like 85 or 85.50.');
	const { today, dayOf } = await clock(db);
	const before = await expectedCash(db, acc, dayOf);
	if (before === 'unreadable') return no('Could not read your cash records. Nothing was changed.');
	const gap = before ? counted - before.expected : null;

	let stamp = new Date();
	let said = '';
	if (gap !== null && gap < 0 && f.get('record_gap') === 'on') {
		let short = gap;
		let added = await addTyped(db, run, acc.id, { posted_on: today, amount_cents: short, description: GAP_WORDS });
		// A row like it is already there from today. Is this the same press arriving twice, or a second
		// count that came up short by the same amount? Read the figure again. When the same press
		// arrived twice, its twin's row has already been taken off the figure, so nothing is missing
		// any more. When the shortfall still stands, it is a new difference: it gets a row of its own.
		for (let n = 2; added.ok && !added.added; n++) {
			const fresh = await cashAccount(db, acc.id);
			const now = fresh ? await expectedCash(db, fresh, dayOf) : null;
			if (now === 'unreadable') return no('Could not read your cash records. Your count wasn’t saved.');
			if (!now || counted - now.expected >= 0) break;
			if (n > GAP_ROWS_A_DAY) return no('That difference is already recorded several times today. Your count wasn’t saved: add what was spent with ＋ Spent cash, then count again.');
			short = counted - now.expected;
			added = await addTyped(db, run, acc.id, { posted_on: today, amount_cents: short, description: `${GAP_WORDS} (${n})` });
		}
		if (!added.ok) return no(`${added.reason} Your count wasn’t saved either.`);
		// The count is stamped after every difference row of today (this press's own, and its twin's
		// when the same press arrived twice), so none of them is taken off the new count again.
		const { data: last } = await db.from('transactions').select('created_at').eq('account_id', acc.id).eq('posted_on', today).like('description', `${GAP_WORDS}%`).order('created_at', { ascending: false }).limit(1).maybeSingle();
		const newest = Math.max(Date.parse(last?.created_at ?? '') || 0, Date.parse(added.created_at ?? '') || 0);
		if (newest) stamp = new Date(Math.max(stamp.getTime(), newest + 1000));
		const where = added.category ? `filed under ${added.category} by one of your rules` : 'waiting on Sort';
		said = added.added ? ` The ${formatMoney(-short)} difference is recorded as cash spent, ${where}.` : ` A ${formatMoney(-gap)} difference was already recorded today, so it wasn’t added twice.`;
	} else if (gap !== null && gap < 0) said = ` That’s ${formatMoney(-gap)} less than the app expected (${formatMoney(before!.expected)}). Nothing was recorded for the difference.`;
	// More than expected: the count is simply the new starting figure. Nothing is made up to explain it.
	else if (gap !== null && gap > 0) said = ` That’s ${formatMoney(gap)} more than the app expected (${formatMoney(before!.expected)}). Your count is the new starting figure. If someone paid you in cash, add it by hand on Sort so it counts as money in.`;
	else if (gap === 0) said = ' That matches what the app expected.';
	else said = ' From now on the app keeps a running figure from what you record.';

	const { data, error } = await db.from('money_accounts').update({ balance_cents: counted, balance_at: stamp.toISOString(), balance_from: 'typed' }).eq('id', acc.id).eq('job', 'cash').select('id');
	if (error || !data?.length) return no('Could not save your count.');
	return ok(`Counted ${formatMoney(counted)} in ${accountLabel(acc)} on ${shortDate(today)}.${said}`);
}

/**
 * "This was cash for my wallet": money taken out at an ATM goes into Cash as a move between
 * your own accounts, so it isn't counted as spending twice (once at the ATM, again when you
 * record what the cash bought). The bank row is only ever read: its text is data.
 */
export async function cashFromAtm(db: Db, run: RunAction, f: FormData): Promise<Result> {
	const acc = await cashAccount(db, String(f.get('cash_id') ?? ''));
	if (!acc) return no('That cash account wasn’t found.');
	const txId = String(f.get('tx_id') ?? '');
	if (!UUID.test(txId)) return no('That transaction wasn’t found.');
	const read = (id: string) => db.from('transactions').select('id, account_id, posted_on, amount_cents, kind, transfer_pair').eq('id', id).maybeSingle();
	const { data: out } = await read(txId);
	if (!out || Number(out.amount_cents) >= 0) return no('That transaction wasn’t found, or it isn’t money going out.');
	if (out.account_id === acc.id) return no('That is already a cash record.');
	// Already a move between your own accounts (its other half may be a real one): left alone.
	if (out.kind === 'transfer') return no('That one is already marked as a move between your own accounts.');
	const { data: from } = await db.from('money_accounts').select('name, nickname, currency').eq('id', out.account_id).maybeSingle();
	if (!from || from.currency !== acc.currency) return no('That account isn’t in the same currency as your cash.');
	const cents = -Number(out.amount_cents);
	// A short piece of the bank row's own id keeps two same-day, same-amount withdrawals apart.
	const added = await addTyped(db, run, acc.id, { posted_on: out.posted_on, amount_cents: cents, description: tidy(`Cash from ${accountLabel(from)} · ${cashRef(txId)}`) });
	if (!added.ok) return no(added.reason);
	if (!added.id) return no('The cash record couldn’t be found after adding it. Check Sort before trying again.');

	// The app never matches a cash record by a guess (findTransfers leaves cash accounts out), so
	// both halves are marked here, by hand: your press is what makes this a move between accounts.
	// If adding the record made the import match the bank row with some other row, that guess is undone.
	const guessed = (await read(txId)).data?.transfer_pair;
	if (guessed && guessed !== added.id) await run('money.set_transfer', { id: guessed, on: false });
	for (const id of [txId, added.id]) {
		const r = await run('money.set_transfer', { id, on: true });
		if (r.status !== 'done') return no(`${why(r, 'Not done.')} The cash record was added: mark both as a transfer on Sort.`);
	}
	// Cash taken out on or before the day of your last count isn't added to the cash figure: that
	// count is taken to include it (the rule is cashExpected's). Said, so the figure not moving is no surprise.
	let counted = '';
	if (acc.balance_cents !== null && acc.balance_at) {
		const countedOn = (await clock(db)).dayOf(acc.balance_at);
		if (out.posted_on <= countedOn) counted = ` Your last count (${shortDate(countedOn)}) is taken to include it, so the figure for cash in your hand stays the same.`;
	}
	return ok(`Moved ${formatMoney(cents)} into ${accountLabel(acc)} as a move between your own accounts. It counts as spending when you record what the cash bought.${counted}`);
}

// ---- the three quick checks ---------------------------------------------------------------

/** "Link them": a budget line and the bill it stands for, so the bill isn't counted twice. */
export async function linkBillToLine(db: Db, f: FormData): Promise<Result> {
	const bill = formId(f);
	const line = String(f.get('line_id') ?? '');
	if (!UUID.test(bill) || !UUID.test(line)) return no('That bill or budget line wasn’t found.');
	const { data: l } = await db.from('budget_lines').select('id, item, flow, frequency').eq('id', line).maybeSingle();
	if (!l || l.flow !== 'expense' || l.frequency === 'once') return no('That budget line wasn’t found.');
	const { data, error } = await db.from('bills').update({ budget_line_id: line }).eq('id', bill).select('name');
	return error || !data?.length ? no('Could not link that bill.') : ok(`Linked ${data[0].name} to ${l.item}. It’s counted once now.`);
}

/** When a quarterly or yearly bill is next due. */
export async function setBillDue(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const due = String(f.get('next_due') ?? '');
	if (!UUID.test(id)) return no('That bill wasn’t found.');
	if (!isIsoDate(due)) return no('Pick the date it’s next due.');
	const { data, error } = await db.from('bills').update({ next_due: due }).eq('id', id).select('name');
	return error || !data?.length ? no('Could not save that date.') : ok(`${data[0].name} is next due ${shortDate(due)}.`);
}

/** When a quarterly, yearly or one-off budget line falls due. */
export async function setLineDue(db: Db, f: FormData): Promise<Result> {
	const id = formId(f);
	const due = String(f.get('next_due') ?? '');
	if (!UUID.test(id)) return no('That budget line wasn’t found.');
	if (!isIsoDate(due)) return no('Pick the date it’s due.');
	const { data, error } = await db.from('budget_lines').update({ next_due: due }).eq('id', id).select('item');
	return error || !data?.length ? no('Could not save that date.') : ok(`${data[0].item} is due ${shortDate(due)}.`);
}
