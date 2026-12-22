// Batch R-1 (Dave, 14 Dec 2026): loads what the tax and super set-aside sum needs, as you.
// Read-only. Every lookup runs through row-level security, so it only ever sees your own rows.
// Estimates, not tax advice: the app shows figures and never moves money.
import type { SupabaseClient } from '@supabase/supabase-js';
import { financialYear, formatMoney, parseMoney } from '../../invoices.ts';
import { paymentsIn, setAsideLine, setAsides, type BenefitIn, type BenefitRow, type SetAsideRow } from '../../tax-set-aside.ts';
import { listInvoices, loadProfile, type InvoiceSummary } from '../invoices.ts';
import { todayFor } from '../tasks.ts';
import { loadBrackets, loadSettings, type MoneySettings } from './money.ts';

type Db = SupabaseClient;

/**
 * Wages and social security this financial year: bank income tagged "Employee wages" or
 * "Social security (Centrelink)", Australian-dollar accounts, not transfers.
 */
export async function loadBankIncome(db: Db, fy: number): Promise<{ wages: { on: string; cents: number }[]; benefits: BenefitIn[] }> {
	const [accounts, txs] = await Promise.all([
		db.from('money_accounts').select('id').eq('currency', 'AUD'),
		db.from('transactions').select('id, account_id, posted_on, amount_cents, description, income_type').in('income_type', ['employee', 'social_security']).neq('kind', 'transfer').gt('amount_cents', 0).gte('posted_on', `${fy}-07-01`).lt('posted_on', `${fy + 1}-07-01`)
	]);
	const aud = new Set((accounts.data ?? []).map((a) => a.id as string));
	const mine = (txs.data ?? []).filter((t) => aud.has(t.account_id as string));
	return {
		wages: mine.filter((t) => t.income_type === 'employee').map((t) => ({ on: t.posted_on as string, cents: Number(t.amount_cents) })),
		benefits: mine.filter((t) => t.income_type === 'social_security').map((t) => ({ id: t.id as string, on: t.posted_on as string, cents: Number(t.amount_cents), description: (t.description as string) ?? '' }))
	};
}

export interface SetAsideView {
	fy: number;
	rows: SetAsideRow[];
	/** Social security payments, each with its before-tax amount and top-up (batch U-1). */
	benefits: BenefitRow[];
	socialSecurityPct: number;
	totals: ReturnType<typeof setAsides>['totals'];
	flatPct: number;
	superPct: number;
	bufferPct: number;
	medicare: boolean;
	/** Where the brackets came from, and when. */
	source: { url: string; date: string };
}

/** The year's set-aside from things already loaded (the Money screen has them all). */
export function buildSetAside(
	fy: number,
	invoices: InvoiceSummary[],
	wages: { on: string; cents: number }[],
	settings: MoneySettings,
	flatPct: number,
	brackets: { rows: readonly { over: number; rate: number }[]; source_url: string; source_date: string },
	benefits: BenefitIn[] = []
): SetAsideView {
	const socialSecurityPct = settings.social_security_withheld_pct;
	const r = setAsides(paymentsIn(invoices, fy), wages, { rows: brackets.rows, medicare: settings.medicare, bufferPct: settings.tax_buffer_pct, flatPct, superPct: settings.super_pct, socialSecurityPct }, benefits);
	return { fy, rows: r.rows, benefits: r.benefits, socialSecurityPct, totals: r.totals, flatPct, superPct: settings.super_pct, bufferPct: settings.tax_buffer_pct, medicare: settings.medicare, source: { url: brackets.source_url, date: brackets.source_date } };
}

/** The same, loading what's missing (the invoice screens). */
export async function loadSetAside(db: Db, today: string, have: { invoices?: InvoiceSummary[]; flatPct?: number } = {}): Promise<SetAsideView> {
	const fy = financialYear(today);
	const [invoices, flatPct, settings, brackets, bankIncome] = await Promise.all([
		have.invoices ?? listInvoices(db),
		have.flatPct ?? loadProfile(db).then((p) => p?.set_aside_pct ?? 0),
		loadSettings(db),
		loadBrackets(db, today),
		loadBankIncome(db, fy)
	]);
	return buildSetAside(fy, invoices, bankIncome.wages, settings, flatPct, brackets.active, bankIncome.benefits);
}

/**
 * Right after a payment is recorded (or an invoice is marked paid): the line that says what to put
 * aside for it. Empty if it can't be worked out (an older year, or a read failed): never a guess.
 */
export async function justPaidLine(db: Db, invoiceId: string, f: FormData): Promise<string> {
	try {
		const view = await loadSetAside(db, await todayFor(db));
		const mine = view.rows.filter((r) => r.invoice_id === invoiceId);
		const amount = parseMoney(f.get('amount'));
		const row = (amount ? [...mine].reverse().find((r) => r.cents === amount) : undefined) ?? mine.find((r) => r.key.startsWith('rest:')) ?? null;
		return row ? `${setAsideLine(row, view, formatMoney)}. An estimate: you move it, the app never does.` : '';
	} catch {
		return '';
	}
}
