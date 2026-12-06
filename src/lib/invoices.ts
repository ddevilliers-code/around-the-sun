// Invoicing (batch F-0, Dave, 2 Dec 2026): the plain logic, shared by the screens and
// the server, kept here so it's easy to test. Money is always whole cents.
// The GST setting is a template choice ("Tax invoice" + 10% GST), not tax advice.

import { addDays, daysBetween } from './recurrence.ts';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';

export interface BusinessProfile {
	name: string;
	abn: string;
	address: string;
	email: string;
	phone: string;
	pay_details: string;
	payid?: string;
	/** Batch L-2: % of each payment to put aside for tax (0-60). A reminder only; never moves money. */
	set_aside_pct?: number;
	logo: string | null;
	accent: string;
	gst_registered: boolean;
	prefix: string;
	next_number: number;
	terms_days: number;
	email_template: string | null;
	default_notes: string;
	terms_rule: TermsRule;
}

export const EMPTY_PROFILE: BusinessProfile = {
	name: '',
	abn: '',
	address: '',
	email: '',
	phone: '',
	pay_details: '',
	payid: '',
	set_aside_pct: 0,
	logo: null,
	accent: '#1e6fd9',
	gst_registered: false,
	prefix: 'INV-',
	next_number: 1,
	terms_days: 14,
	email_template: null,
	default_notes: '',
	terms_rule: 'days'
};

export interface Client {
	id: string;
	name: string;
	first_name: string;
	last_name: string;
	company: string;
	email: string;
	address: string;
	abn: string;
}

export interface LineInput {
	description: string;
	quantity: number;
	unit_cents: number;
	/** Batch F-1: optional date and unit, and the shift (work block) it bills. */
	day?: string | null;
	unit?: string;
	block_id?: string | null;
}

export interface Service {
	id: string;
	name: string;
	unit: string;
	unit_cents: number;
}

/** Units a line or saved service can use ('' = none shown). */
export const UNITS = ['', 'hour', 'day', 'each', 'km', 'item', 'session'] as const;
export const isUnit = (u: string) => (UNITS as readonly string[]).includes(u);

/** "7.5 hours", "1 hour", "12 km", "3" (no unit). */
export function quantityLabel(quantity: number, unit: string | undefined | null): string {
	if (!unit) return String(quantity);
	const plural = quantity !== 1 && ['hour', 'day', 'item', 'session'].includes(unit);
	return `${quantity} ${unit}${plural ? 's' : ''}`;
}

// ---- client names (batch F-1) -----------------------------------------------------

type NameParts = Partial<Pick<Client, 'name' | 'first_name' | 'last_name' | 'company'>> | null | undefined;

const person = (c: NameParts) => [c?.first_name, c?.last_name].map((x) => (x ?? '').trim()).filter(Boolean).join(' ');

/** "Bill to": the company with "Attn: First Last", or just the person. Old invoices fall back to their name. */
export function clientDisplay(c: NameParts): { main: string; attn: string } {
	const company = (c?.company ?? '').trim();
	const who = person(c);
	if (company) return { main: company, attn: who };
	return { main: who || (c?.name ?? '').trim(), attn: '' };
}

/** The list label: "Acme Pty Ltd (Jane Citizen)" or "Jane Citizen". */
export function clientLabel(c: NameParts): string {
	const d = clientDisplay(c);
	return d.attn ? `${d.main} (${d.attn})` : d.main;
}

/** Who "Hi …," is to: the first name, else the person, else the company or old name. */
export function greetingName(c: NameParts): string {
	return (c?.first_name ?? '').trim() || person(c) || (c?.company ?? '').trim() || (c?.name ?? '').trim();
}

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
	draft: 'Draft',
	sent: 'Sent',
	paid: 'Paid',
	cancelled: 'Cancelled'
};

export const invoiceTitle = (gst: boolean) => (gst ? 'Tax invoice' : 'Invoice');

// ---- money ------------------------------------------------------------------------

/** "$1,234.56" (negative shown as "-$5.00"). */
export function formatMoney(cents: number): string {
	const sign = cents < 0 ? '-' : '';
	const abs = Math.abs(Math.round(cents));
	const dollars = Math.floor(abs / 100).toLocaleString('en-AU');
	return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

/** "45", "45.5", "$1,200.00" → cents. Anything else (or more than 2 decimals) → null. */
export function parseMoney(raw: unknown): number | null {
	const s = String(raw ?? '').trim().replace(/^\$/, '').replaceAll(',', '');
	if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
	const [whole, frac = ''] = s.split('.');
	return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** Quantity or hours: up to 2 decimals, above 0. */
export function parseQuantity(raw: unknown): number | null {
	const s = String(raw ?? '').trim();
	if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
	const n = Number(s);
	return n > 0 && n <= 100000 ? n : null;
}

/** One line's amount. Done in whole hundredths so 7.5 × $45.00 is exactly $337.50. */
export function lineCents(quantity: number, unitCents: number): number {
	return Math.round((Math.round(quantity * 100) * unitCents) / 100);
}

/** Subtotal, GST (10% of the subtotal, rounded to the cent) and total. */
/** Batch L-1: what's still owed after part-payments (never below 0). */
export const owingCents = (total: number, payments: { amount_cents: number }[]) => Math.max(0, total - payments.reduce((a, p) => a + p.amount_cents, 0));

/** Batch L-1: the PayID line printed on an invoice, with its number as the reference ('' if no PayID). */
export const payidLine = (payid: string | null | undefined, number: string) => (payid?.trim() ? `PayID: ${payid.trim()} · Reference: ${number}` : '');

export function invoiceTotals(lines: { quantity: number | string; unit_cents: number | string }[], gst: boolean) {
	const subtotal = lines.reduce((a, l) => a + lineCents(Number(l.quantity), Number(l.unit_cents)), 0);
	const tax = gst ? Math.round(subtotal / 10) : 0;
	return { subtotal, gst: tax, total: subtotal + tax };
}

// ---- dates and numbers ----------------------------------------------------------

export type TermsRule = 'days' | 'month_end' | 'next_month_end';
export const TERMS_RULES: { value: TermsRule; label: string }[] = [
	{ value: 'days', label: 'A number of days after the invoice date' },
	{ value: 'month_end', label: 'End of the month' },
	{ value: 'next_month_end', label: 'End of next month' }
];
export const isTermsRule = (v: unknown): v is TermsRule => TERMS_RULES.some((t) => t.value === v);

/** The due date for an invoice dated `issue`, by your payment terms. */
export function dueDateFor(issue: string, rule: TermsRule, days: number): string {
	if (rule === 'days') return addDays(issue, days);
	const [y, m] = issue.split('-').map(Number);
	// Day 0 of the month after = the last day of the month we want.
	const last = new Date(Date.UTC(y, m - 1 + (rule === 'month_end' ? 1 : 2), 0));
	return last.toISOString().slice(0, 10);
}

/** Days past due (0 if not overdue). Only a sent invoice can be overdue. */
export function overdueDays(i: { status: InvoiceStatus; due_date: string }, today: string): number {
	if (i.status !== 'sent' || i.due_date >= today) return 0;
	return daysBetween(i.due_date, today);
}

/** Australian financial year a date falls in, by its starting year: 2026-07-01 → 2026, 2026-06-30 → 2025. */
export function financialYear(isoDate: string): number {
	const [y, m] = isoDate.split('-').map(Number);
	return m >= 7 ? y : y - 1;
}
/** 2026 → "2026–27" */
export const fyLabel = (start: number) => `${start}–${String((start + 1) % 100).padStart(2, '0')}`;

/** "INV-" + 7 → "INV-0007" (the same rule the database uses). */
export const invoiceNumber = (prefix: string, n: number) => `${prefix}${String(n).padStart(4, '0')}`;

/** "2 Dec 2026" */
export function longDate(isoDate: string): string {
	const [y, m, d] = isoDate.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// ---- checks ---------------------------------------------------------------------

/** Australian Business Number: 11 digits that pass the ATO's check-digit sum. Blank is fine. */
export function abnProblem(raw: string): string | null {
	const digits = raw.replace(/\s/g, '');
	if (!digits) return null;
	if (!/^\d{11}$/.test(digits)) return 'An ABN is 11 digits.';
	const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
	const sum = [...digits].reduce((a, c, i) => a + (Number(c) - (i === 0 ? 1 : 0)) * weights[i], 0);
	return sum % 89 === 0 ? null : "That ABN doesn't check out. Double-check the digits.";
}

/** "51824753556" → "51 824 753 556" */
export function formatAbn(raw: string): string {
	const d = raw.replace(/\s/g, '');
	return /^\d{11}$/.test(d) ? `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : raw;
}

export const isHexColour = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);

export const LOGO_MAX_BYTES = 300 * 1024;

/** Logo: PNG or JPEG only (never SVG, which can carry scripts), up to 300 KB. */
export function logoProblem(dataUrl: string): string | null {
	const m = dataUrl.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
	if (!m) return 'The logo must be a PNG or JPG picture.';
	const bytes = Math.floor((m[2].length * 3) / 4) - (m[2].endsWith('==') ? 2 : m[2].endsWith('=') ? 1 : 0);
	if (bytes > LOGO_MAX_BYTES) return 'That logo is too big. Use one under 300 KB.';
	return null;
}

/** A plain email address (no commas, spaces or extra mail fields hidden inside). */
export const looksLikeEmail = (s: string) => /^[^\s@,;?&<>"]+@[^\s@,;?&<>"]+\.[^\s@,;?&<>"]+$/.test(s);

// ---- the email draft ------------------------------------------------------------

export const DEFAULT_EMAIL_TEMPLATE = `Hi {client},

Please find attached invoice {number} for {total}, due {due}.

Thanks,
{business}`;

export interface EmailVars {
	client: string;
	number: string;
	total: string;
	due: string;
	business: string;
}

/** Fills {client}, {number}, {total}, {due} and {business}. Unknown {words} are left as they are. */
export function fillTemplate(template: string, vars: EmailVars): string {
	return template.replace(/\{(client|number|total|due|business)\}/g, (_, k: keyof EmailVars) => vars[k]);
}

export const emailSubject = (number: string, business: string) => `Invoice ${number}${business ? ` from ${business}` : ''}`;

/** A mailto: link that opens the person's own mail app. Everything is safely encoded. */
export function mailtoLink(to: string, subject: string, body: string): string {
	const address = looksLikeEmail(to.trim()) ? encodeURIComponent(to.trim()).replace('%40', '@') : '';
	return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
}

// ---- web mail (batch F-1) ---------------------------------------------------------
// On a PC with no mail program, mailto: links go nowhere (Dave, 2 Dec 2026: Windows hands
// them to Chrome, which has no email site set up). These open a ready-written draft in
// your own Gmail or Outlook.com tab instead. Nothing is sent until you press Send there.

const cleanTo = (to: string) => (looksLikeEmail(to.trim()) ? to.trim() : '');

export function gmailLink(to: string, subject: string, body: string): string {
	const q = new URLSearchParams({ view: 'cm', fs: '1', to: cleanTo(to), su: subject, body });
	return `https://mail.google.com/mail/?${q.toString().replaceAll('+', '%20')}`;
}

export function outlookLink(to: string, subject: string, body: string): string {
	const q = new URLSearchParams({ to: cleanTo(to), subject, body });
	return `https://outlook.live.com/mail/0/deeplink/compose?${q.toString().replaceAll('+', '%20')}`;
}

export type MailWay = 'gmail' | 'outlook' | 'app';
export const MAIL_WAYS: { value: MailWay; label: string }[] = [
	{ value: 'gmail', label: 'Open in Gmail' },
	{ value: 'outlook', label: 'Open in Outlook' },
	{ value: 'app', label: 'Open in mail app' }
];
export const isMailWay = (v: unknown): v is MailWay => MAIL_WAYS.some((w) => w.value === v);

export function mailLink(way: MailWay, to: string, subject: string, body: string): string {
	return way === 'gmail' ? gmailLink(to, subject, body) : way === 'outlook' ? outlookLink(to, subject, body) : mailtoLink(to, subject, body);
}

// ---- spreadsheet export (batch F-1) -----------------------------------------------

/**
 * One CSV cell. Text that starts with = + - @ (or a tab/return) gets a leading ' so a
 * spreadsheet shows it as text instead of running it as a formula.
 */
export function csvCell(v: string | number | null | undefined): string {
	if (v === null || v === undefined) return '';
	if (typeof v === 'number') return String(v);
	const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
	return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = (rows: (string | number | null | undefined)[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** Cents as a plain number for a spreadsheet: 39325 → 393.25 */
export const centsToNumber = (cents: number) => Math.round(cents) / 100;

// ---- tax time (batch F-1) ---------------------------------------------------------

export interface InvoiceMoney {
	number: string;
	client: string;
	issue_date: string;
	due_date: string;
	status: InvoiceStatus;
	paid_on: string | null;
	subtotal: number;
	gst: number;
	total: number;
	/** Part-payments recorded (batch L-1), if loaded. */
	payments?: { paid_on: string; amount_cents: number }[];
}

/**
 * Money that arrived in a financial year for one invoice (batch L-2): each part-payment on its
 * date, plus, once it's marked paid, whatever wasn't recorded as a part-payment, on the paid date.
 */
export function receivedIn(i: InvoiceMoney, fy: number): number {
	const pays = i.payments ?? [];
	const parts = pays.filter((p) => financialYear(p.paid_on) === fy).reduce((a, p) => a + p.amount_cents, 0);
	const rest = i.status === 'paid' && i.paid_on && financialYear(i.paid_on) === fy ? Math.max(0, i.total - pays.reduce((a, p) => a + p.amount_cents, 0)) : 0;
	return parts + rest;
}

/** Still owing on a sent invoice, after part-payments. */
export const owingOn = (i: InvoiceMoney) => (i.status === 'sent' ? owingCents(i.total, i.payments ?? []) : 0);

/** Batch L-2: what to put aside from an amount at your set-aside %, in whole cents. */
export const setAsideCents = (cents: number, pct: number | null | undefined) => (pct && pct > 0 ? Math.round((cents * pct) / 100) : 0);

/** Batch L-2 "who owes me": each client with sent invoices still owing, most owed first. */
export function whoOwes(list: (InvoiceMoney & { client_id: string })[], today: string) {
	const by = new Map<string, { client: string; owing: number; count: number; overdue: number }>();
	for (const i of list) {
		const owing = owingOn(i);
		if (owing <= 0) continue;
		const c = by.get(i.client_id) ?? { client: i.client, owing: 0, count: 0, overdue: 0 };
		by.set(i.client_id, { client: c.client, owing: c.owing + owing, count: c.count + 1, overdue: Math.max(c.overdue, overdueDays(i, today)) });
	}
	return [...by.values()].sort((a, b) => b.owing - a.owing || a.client.localeCompare(b.client));
}

/** A financial year's totals. "Invoiced" counts sent and paid invoices dated in the year; "received" counts payments that arrived in it. */
export function taxYearSummary(list: InvoiceMoney[], fy: number) {
	const live = list.filter((i) => i.status === 'sent' || i.status === 'paid');
	const dated = live.filter((i) => financialYear(i.issue_date) === fy);
	return {
		fy,
		count: dated.length,
		invoiced: dated.reduce((a, i) => a + i.total, 0),
		gst: dated.reduce((a, i) => a + i.gst, 0),
		// Batch L-2: part-payments count when they arrived, and come off what's still owed.
		received: list.reduce((a, i) => a + receivedIn(i, fy), 0),
		owing: dated.reduce((a, i) => a + owingOn(i), 0)
	};
}

/** The financial years that have any sent or paid invoice (newest first), always including `current`. */
export function taxYears(list: InvoiceMoney[], current: number): number[] {
	const years = new Set<number>([current]);
	for (const i of list) {
		if (i.status === 'draft') continue;
		years.add(financialYear(i.issue_date));
		if (i.paid_on) years.add(financialYear(i.paid_on));
	}
	return [...years].sort((a, b) => b - a);
}

/** The spreadsheet for one financial year: every non-draft invoice dated or paid in it. */
export function taxYearCsv(list: InvoiceMoney[], fy: number): string {
	const rows = list
		.filter((i) => i.status !== 'draft' && (financialYear(i.issue_date) === fy || (i.paid_on && financialYear(i.paid_on) === fy)))
		.sort((a, b) => a.issue_date.localeCompare(b.issue_date) || a.number.localeCompare(b.number))
		.map((i) => [
			i.number,
			i.client,
			i.issue_date,
			i.due_date,
			STATUS_LABEL[i.status],
			i.paid_on ?? '',
			centsToNumber(i.subtotal),
			centsToNumber(i.gst),
			centsToNumber(i.total)
		]);
	return toCsv([['Number', 'Client', 'Invoice date', 'Due date', 'Status', 'Paid on', 'Subtotal', 'GST', 'Total'], ...rows]);
}
