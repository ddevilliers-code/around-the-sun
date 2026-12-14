// Invoicing on the server (batch F-0): saving and loading business details, clients and
// invoices. Every read and write goes through the signed-in person's own Supabase client,
// so row-level security keeps each person to their own rows. The database also refuses
// edits to a sent invoice and deleting anything but a draft (0019_invoices.sql).
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	EMPTY_PROFILE,
	abnProblem,
	clientLabel,
	dueDateFor,
	invoiceTotals,
	owingCents,
	formatMoney,
	isHexColour,
	isTermsRule,
	isUnit,
	logoProblem,
	looksLikeEmail,
	parseMoney,
	parseQuantity,
	type BusinessProfile,
	type Client,
	type InvoiceStatus,
	type LineInput,
	type Service,
	owingOn
} from '../invoices.ts';
import { blockMinutes, hoursOf } from '../work.ts';
import { todayFor } from './tasks.ts';
import { formId, formText } from './form-action.ts';
import type { Tracker } from './load.ts';
import { UUID, isIsoDate } from '../checks.ts';
import { no, type Result } from './result.ts';


export interface InvoiceRow {
	id: string;
	number: string;
	client_id: string;
	issue_date: string;
	due_date: string;
	status: InvoiceStatus;
	gst: boolean;
	notes: string;
	snapshot: { business?: Partial<BusinessProfile> | null; client?: Partial<Client> | null } | null;
	sent_at: string | null;
	paid_at: string | null;
	paid_on: string | null;
	created_at: string;
}
export interface LineRow extends LineInput {
	id: string;
	position: number;
}

const PROFILE_COLUMNS =
	'name, abn, address, email, phone, pay_details, payid, set_aside_pct, logo, accent, gst_registered, prefix, next_number, terms_days, email_template, default_notes, terms_rule';
const CLIENT_COLUMNS = 'id, name, first_name, last_name, company, email, address, abn';
const INVOICE_COLUMNS = 'id, number, client_id, issue_date, due_date, status, gst, notes, snapshot, sent_at, paid_at, paid_on, created_at';
const LINE_COLUMNS = 'id, position, description, quantity, unit_cents, day, unit, block_id';

// ---- business details -----------------------------------------------------------

/** The person's business details, or null if not filled in yet. */
export async function loadProfile(db: SupabaseClient, track?: Tracker): Promise<BusinessProfile | null> {
	const r = await db.from('business_profiles').select(PROFILE_COLUMNS).maybeSingle();
	if (r.error) {
		track?.rows({ data: null, error: r.error }, 'business details');
		return null;
	}
	return (r.data as BusinessProfile | null) ?? null;
}

export async function saveProfile(db: SupabaseClient, f: FormData): Promise<Result> {
	const p = {
		name: formText(f, 'name', 120),
		abn: formText(f, 'abn', 20),
		address: formText(f, 'address', 400),
		email: formText(f, 'email', 200),
		phone: formText(f, 'phone', 40),
		pay_details: formText(f, 'pay_details', 600),
		payid: formText(f, 'payid', 120),
		set_aside_pct: Number(String(f.get('set_aside_pct') ?? '').trim() || 0),
		accent: formText(f, 'accent', 7) || EMPTY_PROFILE.accent,
		gst_registered: f.get('gst_registered') === 'on',
		prefix: formText(f, 'prefix', 12),
		next_number: Number(f.get('next_number')),
		terms_days: Number(f.get('terms_days') ?? 0),
		terms_rule: String(f.get('terms_rule') ?? 'days'),
		default_notes: formText(f, 'default_notes', 1000)
	};
	if (!isTermsRule(p.terms_rule)) return no('Pick when payment is due.');
	if (!Number.isInteger(p.set_aside_pct) || p.set_aside_pct < 0 || p.set_aside_pct > 60) return no('Set aside must be a whole number from 0 to 60%.');
	if (!p.name) return no('Add your business or trading name.');
	const abn = abnProblem(p.abn);
	if (abn) return no(abn);
	if (p.email && !looksLikeEmail(p.email)) return no("That email address doesn't look right.");
	if (!isHexColour(p.accent)) return no('Pick a colour from the colour picker.');
	if (!Number.isInteger(p.next_number) || p.next_number < 1 || p.next_number > 999999) return no('The next invoice number must be a whole number from 1.');
	if (!Number.isInteger(p.terms_days) || p.terms_days < 0 || p.terms_days > 120) return no('Payment terms must be 0 to 120 days.');

	// Logo: "keep" (unchanged), "remove", or a new picture.
	const logoField = String(f.get('logo') ?? 'keep');
	const changes: Record<string, unknown> = { ...p, updated_at: new Date().toISOString() };
	if (logoField === 'remove') changes.logo = null;
	else if (logoField !== 'keep') {
		const problem = logoProblem(logoField);
		if (problem) return no(problem);
		changes.logo = logoField;
	}

	const existing = await db.from('business_profiles').select('name').maybeSingle();
	if (existing.error) return no('Could not save that. Try again.');
	const { updated_at: _u, ...insertable } = changes;
	const { error } = existing.data
		? await db.from('business_profiles').update(changes).not('name', 'is', null)
		: await db.from('business_profiles').insert(insertable);
	if (error) return no(error.code === '23505' ? 'That invoice number has already been used.' : 'Could not save that. Try again.');
	return { ok: true, message: 'Business details saved.' };
}

export async function saveEmailTemplate(db: SupabaseClient, f: FormData): Promise<Result> {
	const t = String(f.get('email_template') ?? '').slice(0, 2000);
	const { error, data } = await db
		.from('business_profiles')
		.update({ email_template: t.trim() ? t : null, updated_at: new Date().toISOString() })
		.not('name', 'is', null)
		.select('name');
	if (error || !data?.length) return no('Could not save the message. Fill in your business details first.');
	return { ok: true, message: 'Your usual message is saved.' };
}

// ---- clients ----------------------------------------------------------------------

export async function loadClients(db: SupabaseClient, track?: Tracker): Promise<Client[]> {
	const r = await db.from('clients').select(CLIENT_COLUMNS).order('name');
	return (track ? track.rows(r, 'clients') : (r.data ?? [])) as Client[];
}

/** First name, last name and an optional company. The database builds "name" from them. */
function clientFields(f: FormData) {
	const c = {
		first_name: formText(f, 'first_name', 60),
		last_name: formText(f, 'last_name', 60),
		company: formText(f, 'company', 120),
		email: formText(f, 'email', 200),
		address: formText(f, 'address', 400),
		abn: formText(f, 'abn', 20)
	};
	return { ...c, name: clientLabel(c).slice(0, 120) };
}
function clientProblem(c: ReturnType<typeof clientFields>): string | null {
	if (!c.first_name && !c.company) return 'Add a first name, or a company name.';
	if (c.email && !looksLikeEmail(c.email)) return "That email address doesn't look right.";
	return abnProblem(c.abn);
}

export async function addClient(db: SupabaseClient, f: FormData): Promise<Result> {
	const c = clientFields(f);
	const problem = clientProblem(c);
	if (problem) return no(problem);
	const { data, error } = await db.from('clients').insert(c).select('id').single();
	if (error) return no('Could not save that client. Try again.');
	return { ok: true, message: `${c.name} added.`, id: data.id };
}

export async function updateClient(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const c = clientFields(f);
	const problem = clientProblem(c);
	if (problem) return no(problem);
	const { data, error } = await db.from('clients').update(c).eq('id', id).select('id');
	if (error || !data?.length) return no('Could not save that client. Try again.');
	return { ok: true, message: `${c.name} saved.` };
}

export async function deleteClient(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const { data, error } = await db.from('clients').delete().eq('id', id).select('id');
	if (error?.code === '23503') return no('This client has invoices, so they stay (old invoices need them).');
	if (error || !data?.length) return no('Could not remove that client. Try again.');
	return { ok: true, message: 'Client removed.' };
}

// ---- invoices ---------------------------------------------------------------------

export interface InvoiceSummary {
	id: string;
	number: string;
	client: string;
	client_id: string;
	issue_date: string;
	due_date: string;
	status: InvoiceStatus;
	paid_on: string | null;
	subtotal: number;
	gst: number;
	total: number;
	/** Part-payments recorded (batch L-1). */
	payments: { id?: string; paid_on: string; amount_cents: number }[];
}

export async function listInvoices(db: SupabaseClient, track?: Tracker): Promise<InvoiceSummary[]> {
	const r = await db
		.from('invoices')
		.select('id, number, client_id, issue_date, due_date, status, gst, paid_on, snapshot, clients(name, first_name, last_name, company), invoice_lines(quantity, unit_cents), invoice_payments(id, paid_on, amount_cents)')
		.order('created_at', { ascending: false });
	type Row = Pick<InvoiceRow, 'id' | 'number' | 'client_id' | 'issue_date' | 'due_date' | 'status' | 'gst' | 'paid_on' | 'snapshot'> & {
		clients: Pick<Client, 'name' | 'first_name' | 'last_name' | 'company'> | null;
		invoice_lines: { quantity: number; unit_cents: number }[];
		invoice_payments: { id: string; paid_on: string; amount_cents: number }[] | null;
	};
	const rows = (track ? track.rows(r, 'invoices') : (r.data ?? [])) as unknown as Row[];
	return rows.map((i) => {
		const t = invoiceTotals(i.invoice_lines, i.gst);
		return {
			id: i.id,
			number: i.number,
			client: clientLabel(i.snapshot?.client ?? i.clients),
			client_id: i.client_id,
			issue_date: i.issue_date,
			due_date: i.due_date,
			status: i.status,
			paid_on: i.paid_on,
			subtotal: t.subtotal,
			gst: t.gst,
			total: t.total,
			payments: i.invoice_payments ?? []
		};
	});
}

/** "Owed to me": sent but not yet paid, less any part-payments (batch L-2). */
export const owedCents = (list: InvoiceSummary[]) => list.reduce((a, i) => a + owingOn(i), 0);

export async function createInvoice(db: SupabaseClient, f: FormData): Promise<Result> {
	const client = String(f.get('client_id') ?? '');
	if (!client) return no('Pick a client first (or add one).');
	const profile = await loadProfile(db);
	if (!profile) return no('Fill in your business details first.');
	const issue = await todayFor(db);
	const due = dueDateFor(issue, profile.terms_rule ?? 'days', profile.terms_days);
	const { data, error } = await db.rpc('create_invoice', { p_client: client, p_issue: issue, p_due: due });
	if (error) return no(error.code === '23505' ? 'That invoice number has already been used. Change "Next invoice number" in your business details.' : 'Could not start the invoice. Try again.');
	return { ok: true, message: 'Invoice started.', id: String(data) };
}

export async function loadInvoice(db: SupabaseClient, id: string) {
	const [inv, lines] = await Promise.all([
		db.from('invoices').select(INVOICE_COLUMNS).eq('id', id).maybeSingle(),
		db.from('invoice_lines').select(LINE_COLUMNS).eq('invoice_id', id).order('position')
	]);
	if (inv.error || lines.error) return { error: true as const };
	if (!inv.data) return { error: false as const, invoice: null };
	return {
		error: false as const,
		invoice: inv.data as InvoiceRow,
		lines: (lines.data ?? []).map((l) => ({ ...l, quantity: Number(l.quantity), unit_cents: Number(l.unit_cents) })) as LineRow[]
	};
}

/** Reads the line rows from the form: description[], quantity[], rate[]. Blank rows are skipped. */
export function readLines(f: FormData): { lines: LineInput[] } | { problem: string } {
	const d = f.getAll('description').map(String);
	const q = f.getAll('quantity').map(String);
	const r = f.getAll('rate').map(String);
	const days = f.getAll('day').map(String);
	const units = f.getAll('unit').map(String);
	const blocks = f.getAll('block_id').map(String);
	const lines: LineInput[] = [];
	for (let i = 0; i < d.length; i++) {
		const description = d[i].trim().slice(0, 300);
		if (!description && !(q[i] ?? '').trim() && !(r[i] ?? '').trim()) continue;
		const day = (days[i] ?? '').trim();
		if (day && !isIsoDate(day)) return { problem: `Line ${i + 1}: that date doesn't look right.` };
		const unit = (units[i] ?? '').trim();
		if (!isUnit(unit)) return { problem: `Line ${i + 1}: pick a unit from the list.` };
		const block_id = UUID.test(blocks[i] ?? '') ? blocks[i] : null;
		if (!description) return { problem: `Line ${i + 1} needs a description.` };
		const quantity = parseQuantity(q[i]);
		if (quantity === null) return { problem: `Line ${i + 1}: the quantity or hours should be a number like 1 or 7.5.` };
		const unit_cents = parseMoney(r[i]);
		if (unit_cents === null) return { problem: `Line ${i + 1}: the rate should be an amount like 45 or 45.50.` };
		lines.push({ description, quantity, unit_cents, day: day || null, unit, block_id });
	}
	if (lines.length > 50) return { problem: 'An invoice can have up to 50 lines.' };
	return { lines };
}

/** Saves a draft: client, dates, GST, notes and all its lines. */
export async function saveDraft(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const issue_date = String(f.get('issue_date') ?? '');
	const due_date = String(f.get('due_date') ?? '');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(issue_date) || !/^\d{4}-\d{2}-\d{2}$/.test(due_date)) return no('Pick the invoice date and due date.');
	if (due_date < issue_date) return no("The due date can't be before the invoice date.");
	const read = readLines(f);
	if ('problem' in read) return no(read.problem);

	const { data, error } = await db
		.from('invoices')
		.update({ client_id: String(f.get('client_id') ?? ''), issue_date, due_date, gst: f.get('gst') === 'on', notes: formText(f, 'notes', 1000) })
		.eq('id', id)
		.eq('status', 'draft')
		.select('id');
	if (error || !data?.length) return no('Could not save. Only a draft can be changed.');
	return replaceLines(db, id, read.lines);
}

/** Replace a draft's lines (they're only ever changed together). */
async function replaceLines(db: SupabaseClient, invoiceId: string, lines: LineInput[]): Promise<Result> {
	const del = await db.from('invoice_lines').delete().eq('invoice_id', invoiceId);
	if (del.error) return no('Could not save the lines. Try again.');
	if (lines.length) {
		const ins = await db.from('invoice_lines').insert(lines.map((l, position) => ({ ...l, invoice_id: invoiceId, position })));
		if (ins.error?.code === '23505') return no('One of those shifts is already on another invoice.');
		if (ins.error) return no('Could not save the lines. Try again.');
	}
	return { ok: true, message: 'Saved.' };
}

const STATUS_MESSAGE: Partial<Record<InvoiceStatus, string>> = {
	sent: 'Marked as sent. It can no longer be changed.',
	paid: 'Marked as paid. 🎉',
	cancelled: 'Marked as cancelled.'
};

export async function setStatus(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const status = String(f.get('status') ?? '') as InvoiceStatus;
	if (!['sent', 'paid', 'cancelled'].includes(status)) return no('That status is not allowed.');
	if (status === 'sent') {
		const lines = await db.from('invoice_lines').select('id', { count: 'exact', head: true }).eq('invoice_id', id);
		if (!lines.count) return no('Add at least one line before sending.');
	}
	const changes: Record<string, unknown> = { status };
	if (status === 'paid') {
		// The date the money arrived (today if not given). It drives the tax-year totals.
		const today = await todayFor(db);
		const paidOn = String(f.get('paid_on') ?? '').trim() || today;
		if (!isIsoDate(paidOn)) return no('Pick the date the money arrived.');
		if (paidOn > today) return no("The paid date can't be in the future.");
		changes.paid_on = paidOn;
	}
	const { data, error } = await db.from('invoices').update(changes).eq('id', id).select('id');
	if (error || !data?.length) return no("Could not change that invoice's status.");
	return { ok: true, message: STATUS_MESSAGE[status] ?? 'Saved.' };
}

// ---- part-payments (batch L-1) ------------------------------------------------------
// Record-keeping only: the app never moves money. When the payments reach the total, the
// invoice is marked paid (dated the last payment); removing one reopens it as sent.

export interface Payment {
	id: string;
	paid_on: string;
	amount_cents: number;
	note: string;
}

export async function loadPayments(db: SupabaseClient, invoiceId: string, track?: Tracker): Promise<Payment[]> {
	const r = await db.from('invoice_payments').select('id, paid_on, amount_cents, note').eq('invoice_id', invoiceId).order('paid_on').order('created_at');
	if (r.error) track?.rows({ data: null, error: r.error }, 'payments');
	return (r.data ?? []) as Payment[];
}

/** The invoice's status and total, and what's been paid so far (null if it can't be read). */
async function payState(db: SupabaseClient, id: string) {
	const one = await loadInvoice(db, id);
	if (one.error || !one.invoice) return null;
	const payments = await db.from('invoice_payments').select('amount_cents').eq('invoice_id', id);
	if (payments.error) return null;
	const total = invoiceTotals(one.lines ?? [], one.invoice.gst).total;
	return { status: one.invoice.status, number: one.invoice.number, total, owing: owingCents(total, payments.data ?? []) };
}

export async function addPayment(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const amount = parseMoney(f.get('amount'));
	if (amount === null || amount < 1) return no('Enter the amount that arrived, like 250 or 250.50.');
	const today = await todayFor(db);
	const paidOn = String(f.get('paid_on') ?? '').trim() || today;
	if (!isIsoDate(paidOn)) return no('Pick the date the money arrived.');
	if (paidOn > today) return no("The date can't be in the future.");
	const s = await payState(db, id);
	if (!s) return no('Could not read that invoice. Try again.');
	if (s.status !== 'sent') return no('Part-payments are for sent invoices that aren’t paid yet.');
	if (amount > s.owing) return no(`That's more than the ${formatMoney(s.owing)} still owing.`);
	const ins = await db.from('invoice_payments').insert({ invoice_id: id, paid_on: paidOn, amount_cents: amount, note: formText(f, 'note', 120) });
	if (ins.error) return no('Could not save that payment. Try again.');
	const left = s.owing - amount;
	if (left > 0) return { ok: true, message: `${formatMoney(amount)} recorded. ${formatMoney(left)} still owing.` };
	const paid = await db.from('invoices').update({ status: 'paid', paid_on: paidOn }).eq('id', id).select('id');
	if (paid.error || !paid.data?.length) return no('Payment saved, but marking it paid didn’t work. Press Mark as paid.');
	return { ok: true, message: `${formatMoney(amount)} recorded. Paid in full. 🎉` };
}

export async function removePayment(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const payment = String(f.get('payment') ?? '');
	if (!UUID.test(payment)) return no('Which payment?');
	const del = await db.from('invoice_payments').delete().eq('id', payment).eq('invoice_id', id).select('id');
	if (del.error || !del.data?.length) return no('Could not remove that payment.');
	const s = await payState(db, id);
	if (s?.status === 'paid' && s.owing > 0) await db.from('invoices').update({ status: 'sent' }).eq('id', id);
	return { ok: true, message: s && s.owing > 0 ? `Payment removed. ${formatMoney(s.owing)} still owing.` : 'Payment removed.' };
}

export async function deleteDraft(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const { data, error } = await db.from('invoices').delete().eq('id', id).eq('status', 'draft').select('id');
	if (error || !data?.length) return no('Only a draft can be deleted. A sent invoice can be marked cancelled.');
	return { ok: true, message: 'Draft deleted.' };
}

// ---- saved services and rates (batch F-1) -----------------------------------------

export async function loadServices(db: SupabaseClient, track?: Tracker): Promise<Service[]> {
	const r = await db.from('services').select('id, name, unit, unit_cents').order('name');
	const rows = (track ? track.rows(r, 'saved services') : (r.data ?? [])) as Service[];
	return rows.map((s) => ({ ...s, unit_cents: Number(s.unit_cents) }));
}

function serviceFields(f: FormData): { values: Omit<Service, 'id'> } | { problem: string } {
	const name = formText(f, 'name', 80);
	if (!name) return { problem: 'Give the service a name, like "Support work".' };
	const unit = formText(f, 'unit', 12);
	if (!unit || !isUnit(unit)) return { problem: 'Pick a unit (hour, day, each…).' };
	const unit_cents = parseMoney(f.get('rate'));
	if (unit_cents === null) return { problem: 'The rate should be an amount like 45 or 45.50.' };
	return { values: { name, unit, unit_cents } };
}

export async function addService(db: SupabaseClient, f: FormData): Promise<Result> {
	const s = serviceFields(f);
	if ('problem' in s) return no(s.problem);
	const { error } = await db.from('services').insert(s.values);
	if (error) return no('Could not save that service. Try again.');
	return { ok: true, message: `${s.values.name} saved.` };
}

export async function updateService(db: SupabaseClient, f: FormData): Promise<Result> {
	const s = serviceFields(f);
	if ('problem' in s) return no(s.problem);
	const { data, error } = await db.from('services').update(s.values).eq('id', formId(f)).select('id');
	if (error || !data?.length) return no('Could not save that service. Try again.');
	return { ok: true, message: `${s.values.name} saved.` };
}

export async function deleteService(db: SupabaseClient, f: FormData): Promise<Result> {
	const { data, error } = await db.from('services').delete().eq('id', formId(f)).select('id');
	if (error || !data?.length) return no('Could not remove that service. Try again.');
	return { ok: true, message: 'Service removed. Invoices that used it keep their lines.' };
}

// ---- bill my shifts (batch F-1) -----------------------------------------------------

export interface BillableBlock {
	id: string;
	kind: string;
	title: string;
	day: string;
	minutes: number;
	done: boolean;
}

/**
 * Your work blocks from `from` to `to` (never future days) that aren't already on an
 * invoice (a cancelled invoice frees its shifts). Row-level security keeps it to your own.
 */
export async function billableBlocks(db: SupabaseClient, from: string, to: string): Promise<BillableBlock[] | null> {
	if (!isIsoDate(from) || !isIsoDate(to) || to < from) return [];
	const today = await todayFor(db);
	const until = to > today ? today : to;
	const [blocks, billed] = await Promise.all([
		db
			.from('work_blocks')
			.select('id, kind, title, day, starts, ends, minutes, done_at')
			.is('deleted_at', null)
			.gte('day', from)
			.lte('day', until)
			.order('day')
			.order('starts', { nullsFirst: true }),
		db.from('invoice_lines').select('block_id, invoices!inner(status)').not('block_id', 'is', null).neq('invoices.status', 'cancelled')
	]);
	if (blocks.error || billed.error) return null;
	const taken = new Set((billed.data ?? []).map((l) => l.block_id as string));
	return (blocks.data ?? [])
		.filter((b) => !taken.has(b.id))
		.map((b) => ({ id: b.id, kind: b.kind, title: b.title, day: b.day, minutes: blockMinutes(b), done: !!b.done_at }));
}

/** Adds the picked shifts to a draft as lines: date, hours × the saved service's rate. */
export async function billShifts(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = formId(f);
	const picked = [...new Set(f.getAll('block').map(String))];
	if (!picked.length) return no('Tick at least one shift to bill.');
	const [one, svc, blocks] = await Promise.all([
		loadInvoice(db, id),
		db.from('services').select('id, name, unit, unit_cents').eq('id', String(f.get('service_id') ?? '')).maybeSingle(),
		db.from('work_blocks').select('id, kind, title, day, starts, ends, minutes').is('deleted_at', null).in('id', picked)
	]);
	if (one.error || svc.error || blocks.error) return no('Could not load that. Try again.');
	if (!one.invoice || one.invoice.status !== 'draft') return no('Shifts can only be added to a draft.');
	if (!svc.data) return no('Pick a saved service for the rate (add one under "Saved services" first).');
	if ((blocks.data ?? []).length !== picked.length) return no("One of those shifts couldn't be found.");
	const lines = one.lines ?? [];
	if (lines.length + picked.length > 50) return no('An invoice can have up to 50 lines.');

	const service = svc.data as Service;
	const perHour = service.unit === 'hour';
	const added: LineInput[] = (blocks.data ?? [])
		.sort((a, b) => (a.day + (a.starts ?? '')).localeCompare(b.day + (b.starts ?? '')))
		.map((b) => {
			const sameName = b.title.trim().toLowerCase() === service.name.trim().toLowerCase();
			return {
				description: (sameName ? service.name : `${service.name} · ${b.title}`).slice(0, 300),
				quantity: perHour ? hoursOf(blockMinutes(b)) : 1,
				unit_cents: Number(service.unit_cents),
				day: b.day,
				unit: service.unit,
				block_id: b.id
			};
		})
		.filter((l) => l.quantity > 0);
	if (!added.length) return no('Those shifts have no length to bill.');
	const keep: LineInput[] = lines.map(({ description, quantity, unit_cents, day, unit, block_id }) => ({ description, quantity, unit_cents, day, unit, block_id }));
	const r = await replaceLines(db, id, [...keep, ...added]);
	return r.ok ? { ok: true, message: `${added.length} shift${added.length === 1 ? '' : 's'} added. Check them, then save.` } : r;
}

// ---- bill again (batch F-1) ---------------------------------------------------------

/** Copies an invoice into a new draft: same client, lines and notes; next number, today's date. */
export async function billAgain(db: SupabaseClient, f: FormData): Promise<Result> {
	const one = await loadInvoice(db, formId(f));
	if (one.error || !one.invoice) return no('Could not load that invoice. Try again.');
	const old = one.invoice;
	const fd = new FormData();
	fd.set('client_id', old.client_id);
	const made = await createInvoice(db, fd);
	if (!made.ok || !made.id) return made;
	const upd = await db.from('invoices').update({ notes: old.notes, gst: old.gst }).eq('id', made.id).eq('status', 'draft');
	if (upd.error) return no('The new draft was started, but its notes could not be copied.');
	// Dates and shifts aren't copied: they belong to the old invoice.
	const lines: LineInput[] = (one.lines ?? []).map(({ description, quantity, unit_cents, unit }) => ({ description, quantity, unit_cents, unit, day: null, block_id: null }));
	const r = await replaceLines(db, made.id, lines);
	if (!r.ok) return no('The new draft was started, but its lines could not be copied. Add them by hand.');
	return { ok: true, message: 'Copied into a new draft.', id: made.id };
}
