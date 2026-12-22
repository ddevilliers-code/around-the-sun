// Batch R-1 (Dave, 14 Dec 2026): what to put aside for tax and super each time an invoice is paid.
// Invoice payments are the one record of sole trader income (Dave: all of it is invoiced here).
// Pure sums, no database. Estimates, not tax advice: the app shows figures and never moves money.
import { grossFromNet, setAsideFor, type Bracket } from './money.ts';
import { financialYear, setAsideCents, type InvoiceStatus } from './invoices.ts';

/** The parts of an invoice the sum needs. */
export interface InvoiceForTax {
	id?: string;
	number: string;
	client: string;
	status: InvoiceStatus;
	paid_on: string | null;
	subtotal: number;
	total: number;
	payments?: { id?: string; paid_on: string; amount_cents: number }[];
}

/** One lot of invoice money that arrived. */
export interface PaymentIn {
	/** The part-payment's id, or `rest:<number>` for what a paid invoice had left on its paid date. */
	key: string;
	invoice_id: string | null;
	number: string;
	client: string;
	paid_on: string;
	/** What arrived. */
	cents: number;
	/** The part that is income: the same, less any GST on the invoice. */
	incomeCents: number;
}

/** Highest super percent the app accepts (matches the database check). */
export const SUPER_PCT_MAX = 30;

/** GST is collected for the tax office, so it isn't income: a payment counts in the invoice's own subtotal-to-total share. */
const withoutGst = (cents: number, i: InvoiceForTax) => (i.total > 0 && i.subtotal < i.total ? Math.round((cents * i.subtotal) / i.total) : cents);

/**
 * Every invoice payment that arrived in a financial year, oldest first: each part-payment on its
 * date, plus, once an invoice is marked paid, whatever wasn't recorded as a part-payment, on the
 * paid date (the same rule as `receivedIn`).
 */
export function paymentsIn(list: InvoiceForTax[], fy: number): PaymentIn[] {
	const out: PaymentIn[] = [];
	for (const i of list) {
		if (i.status !== 'sent' && i.status !== 'paid') continue;
		const pays = i.payments ?? [];
		const base = { invoice_id: i.id ?? null, number: i.number, client: i.client };
		pays.forEach((p, n) => {
			if (p.amount_cents > 0 && financialYear(p.paid_on) === fy) out.push({ ...base, key: p.id ?? `${i.number}:${n}`, paid_on: p.paid_on, cents: p.amount_cents, incomeCents: withoutGst(p.amount_cents, i) });
		});
		const rest = i.status === 'paid' && i.paid_on ? Math.max(0, i.total - pays.reduce((a, p) => a + p.amount_cents, 0)) : 0;
		if (rest > 0 && i.paid_on && financialYear(i.paid_on) === fy) out.push({ ...base, key: `rest:${i.number}`, paid_on: i.paid_on, cents: rest, incomeCents: withoutGst(rest, i) });
	}
	return out.sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.number.localeCompare(b.number) || a.key.localeCompare(b.key));
}

export interface SetAsideOptions {
	rows: readonly Bracket[];
	medicare: boolean;
	/** Safety buffer on the bracket estimate, in percent. */
	bufferPct: number;
	/** The flat percent from Business details (0 = none). */
	flatPct: number;
	/** Super as a percent of each payment (0 = none). */
	superPct: number;
	/** The percent Centrelink takes out for tax before paying (batch U-1); 0 if left out. */
	socialSecurityPct?: number;
}

/** One social security (Centrelink) payment as it landed in the bank. */
export interface BenefitIn {
	id?: string;
	on: string;
	/** What landed, after tax was taken out. */
	cents: number;
	description?: string;
}

/** A social security payment with its before-tax amount and any top-up to put aside (batch U-1). */
export interface BenefitRow extends BenefitIn {
	/** Before tax: what landed ÷ (1 − the percent taken out). This is what counts for the brackets. */
	gross: number;
	/** Already taken out for tax. */
	withheld: number;
	/** ATO brackets: the extra tax this payment adds on top of the year so far, plus the buffer. */
	tax: number;
	/** What to put aside on top of what was taken: tax − withheld, never below zero. */
	topUp: number;
	runningAfter: number;
}

export interface SetAsideRow extends PaymentIn {
	/** ATO brackets: the extra tax this payment adds on top of the year so far, plus the buffer. */
	tax: number;
	/** The flat percent of the same payment, for comparison. */
	flat: number;
	super: number;
	/** Income for the brackets after this payment (wages and invoice income). */
	runningAfter: number;
}

/**
 * What to put aside for each invoice payment in one financial year. Wages (tax already withheld)
 * only move you up the brackets. Social security (batch U-1) counts at its before-tax amount, and
 * gets a top-up when the percent already taken out is less than the estimated tax on it. On the
 * same day, wages count first, then social security, then invoices, so the estimate leans high.
 */
export function setAsides(payments: PaymentIn[], wages: { on: string; cents: number }[], o: SetAsideOptions, benefits: BenefitIn[] = []) {
	// order: 0 wages, 1 social security, 2 invoice payments
	type Step = { on: string; order: 0 | 1 | 2; cents: number; pay?: PaymentIn; benefit?: BenefitIn };
	const ssPct = o.socialSecurityPct ?? 0;
	const steps: Step[] = [
		...wages.filter((w) => w.cents > 0).map((w) => ({ on: w.on, order: 0 as const, cents: w.cents })),
		...benefits.filter((b) => b.cents > 0).map((b) => ({ on: b.on, order: 1 as const, cents: grossFromNet(b.cents, ssPct), benefit: b })),
		...payments.map((p) => ({ on: p.paid_on, order: 2 as const, cents: p.incomeCents, pay: p }))
	];
	steps.sort((a, b) => a.on.localeCompare(b.on) || a.order - b.order);
	let running = 0;
	const rows: SetAsideRow[] = [];
	const benefitRows: BenefitRow[] = [];
	for (const s of steps) {
		if (s.benefit) {
			const withheld = s.cents - s.benefit.cents;
			const tax = setAsideFor(s.cents, running, o.rows, o.medicare, o.bufferPct);
			benefitRows.push({ ...s.benefit, gross: s.cents, withheld, tax, topUp: Math.max(0, tax - withheld), runningAfter: running + s.cents });
		}
		if (s.pay) {
			rows.push({
				...s.pay,
				tax: setAsideFor(s.cents, running, o.rows, o.medicare, o.bufferPct),
				flat: setAsideCents(s.cents, o.flatPct),
				super: setAsideCents(s.cents, Math.min(Math.max(o.superPct, 0), SUPER_PCT_MAX)),
				runningAfter: running + s.cents
			});
		}
		running += s.cents;
	}
	const sum = (pick: (r: SetAsideRow) => number) => rows.reduce((a, r) => a + pick(r), 0);
	const wageCents = steps.filter((s) => s.order === 0).reduce((a, s) => a + s.cents, 0);
	const ben = (pick: (r: BenefitRow) => number) => benefitRows.reduce((a, r) => a + pick(r), 0);
	const invoiceTax = sum((r) => r.tax);
	const topUp = ben((r) => r.topUp);
	return {
		rows,
		benefits: benefitRows,
		totals: {
			wages: wageCents,
			income: sum((r) => r.incomeCents),
			received: sum((r) => r.cents),
			/** Everything to put aside for tax: on invoice payments, plus social security top-ups. */
			tax: invoiceTax + topUp,
			invoiceTax,
			flat: sum((r) => r.flat),
			super: sum((r) => r.super),
			/** Social security: before tax, what landed, what was already taken, and the top-ups. */
			socialSecurity: ben((r) => r.gross),
			socialSecurityLanded: ben((r) => r.cents),
			withheld: ben((r) => r.withheld),
			topUp,
			bracketIncome: running
		}
	};
}

export interface AccountCheckInput {
	/** The account with the job "Tax", if there is one. */
	account: { balance_cents: number | null; balance_at?: string | null } | null;
	/** Tax to put aside this year (the bracket estimate). */
	taxCents: number;
	superCents: number;
	/** Is super kept in the tax account too? */
	superInAccount: boolean;
	/** What was already in the account for earlier years. */
	openingCents: number;
	/** Money that left the tax account this year and wasn't a transfer (amounts as positive cents). */
	paidOutCents: number;
}

export interface AccountCheck {
	state: 'no_account' | 'no_balance' | 'short' | 'ahead' | 'even';
	should: number;
	actual: number | null;
	/** Actual minus should: below zero is short. */
	diff: number;
	counted: { opening: number; tax: number; super: number; paidOut: number };
}

/**
 * Should be in the tax account = already there for earlier years + this year's set-aside
 * (tax, plus super if it's kept there) − what was paid out of it this year; never below zero.
 */
export function taxAccountCheck(i: AccountCheckInput): AccountCheck {
	const counted = { opening: Math.max(0, i.openingCents), tax: Math.max(0, i.taxCents), super: i.superInAccount ? Math.max(0, i.superCents) : 0, paidOut: Math.max(0, i.paidOutCents) };
	const should = Math.max(0, counted.opening + counted.tax + counted.super - counted.paidOut);
	if (!i.account) return { state: 'no_account', should, actual: null, diff: 0, counted };
	if (i.account.balance_cents == null) return { state: 'no_balance', should, actual: null, diff: 0, counted };
	const diff = i.account.balance_cents - should;
	return { state: diff < 0 ? 'short' : diff > 0 ? 'ahead' : 'even', should, actual: i.account.balance_cents, diff, counted };
}

/** The one line shown under a payment: "Put aside $X for tax (ATO estimate) · flat 30%: $Y · super 12%: $Z". */
export function setAsideLine(r: Pick<SetAsideRow, 'tax' | 'flat' | 'super'>, o: { flatPct: number; superPct: number }, money: (cents: number) => string): string {
	const parts = [`Put aside ${money(r.tax)} for tax (ATO estimate)`];
	if (o.flatPct > 0) parts.push(`flat ${o.flatPct}%: ${money(r.flat)}`);
	if (o.superPct > 0) parts.push(`super ${o.superPct}%: ${money(r.super)}`);
	return parts.join(' · ');
}
