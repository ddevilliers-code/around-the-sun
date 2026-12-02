// Invoicing on the server (batch F-0): saving and loading business details, clients and
// invoices. Every read and write goes through the signed-in person's own Supabase client,
// so row-level security keeps each person to their own rows. The database also refuses
// edits to a sent invoice and deleting anything but a draft (0019_invoices.sql).
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	EMPTY_PROFILE,
	abnProblem,
	addDaysIso,
	invoiceTotals,
	isHexColour,
	logoProblem,
	looksLikeEmail,
	parseMoney,
	parseQuantity,
	type BusinessProfile,
	type Client,
	type InvoiceStatus,
	type LineInput
} from '../invoices.ts';
import { todayFor } from './tasks.ts';
import type { Tracker } from './load.ts';

export type Result = { ok: true; message: string; id?: string } | { ok: false; message: string };
const no = (message: string): Result => ({ ok: false, message });

const text = (f: FormData, key: string, max: number) => String(f.get(key) ?? '').trim().slice(0, max);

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
	created_at: string;
}
export interface LineRow extends LineInput {
	id: string;
	position: number;
}

const PROFILE_COLUMNS = 'name, abn, address, email, phone, pay_details, logo, accent, gst_registered, prefix, next_number, terms_days, email_template';
const CLIENT_COLUMNS = 'id, name, email, address, abn';
const INVOICE_COLUMNS = 'id, number, client_id, issue_date, due_date, status, gst, notes, snapshot, sent_at, paid_at, created_at';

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
		name: text(f, 'name', 120),
		abn: text(f, 'abn', 20),
		address: text(f, 'address', 400),
		email: text(f, 'email', 200),
		phone: text(f, 'phone', 40),
		pay_details: text(f, 'pay_details', 600),
		accent: text(f, 'accent', 7) || EMPTY_PROFILE.accent,
		gst_registered: f.get('gst_registered') === 'on',
		prefix: text(f, 'prefix', 12),
		next_number: Number(f.get('next_number')),
		terms_days: Number(f.get('terms_days'))
	};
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

function clientFields(f: FormData) {
	return { name: text(f, 'name', 120), email: text(f, 'email', 200), address: text(f, 'address', 400), abn: text(f, 'abn', 20) };
}
function clientProblem(c: ReturnType<typeof clientFields>): string | null {
	if (!c.name) return "Add the client's name.";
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
	const id = String(f.get('id') ?? '');
	const c = clientFields(f);
	const problem = clientProblem(c);
	if (problem) return no(problem);
	const { data, error } = await db.from('clients').update(c).eq('id', id).select('id');
	if (error || !data?.length) return no('Could not save that client. Try again.');
	return { ok: true, message: `${c.name} saved.` };
}

export async function deleteClient(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = String(f.get('id') ?? '');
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
	issue_date: string;
	due_date: string;
	status: InvoiceStatus;
	total: number;
}

export async function listInvoices(db: SupabaseClient, track?: Tracker): Promise<InvoiceSummary[]> {
	const r = await db
		.from('invoices')
		.select('id, number, issue_date, due_date, status, gst, snapshot, clients(name), invoice_lines(quantity, unit_cents)')
		.order('created_at', { ascending: false });
	type Row = Pick<InvoiceRow, 'id' | 'number' | 'issue_date' | 'due_date' | 'status' | 'gst' | 'snapshot'> & {
		clients: { name: string } | null;
		invoice_lines: { quantity: number; unit_cents: number }[];
	};
	const rows = (track ? track.rows(r, 'invoices') : (r.data ?? [])) as unknown as Row[];
	return rows.map((i) => ({
		id: i.id,
		number: i.number,
		client: i.snapshot?.client?.name ?? i.clients?.name ?? '',
		issue_date: i.issue_date,
		due_date: i.due_date,
		status: i.status,
		total: invoiceTotals(i.invoice_lines, i.gst).total
	}));
}

/** "Owed to me": sent but not yet paid. */
export const owedCents = (list: InvoiceSummary[]) => list.filter((i) => i.status === 'sent').reduce((a, i) => a + i.total, 0);

export async function createInvoice(db: SupabaseClient, f: FormData): Promise<Result> {
	const client = String(f.get('client_id') ?? '');
	if (!client) return no('Pick a client first (or add one).');
	const profile = await loadProfile(db);
	if (!profile) return no('Fill in your business details first.');
	const issue = await todayFor(db);
	const { data, error } = await db.rpc('create_invoice', { p_client: client, p_issue: issue, p_due: addDaysIso(issue, profile.terms_days) });
	if (error) return no(error.code === '23505' ? 'That invoice number has already been used. Change "Next invoice number" in your business details.' : 'Could not start the invoice. Try again.');
	return { ok: true, message: 'Invoice started.', id: String(data) };
}

export async function loadInvoice(db: SupabaseClient, id: string) {
	const [inv, lines] = await Promise.all([
		db.from('invoices').select(INVOICE_COLUMNS).eq('id', id).maybeSingle(),
		db.from('invoice_lines').select('id, position, description, quantity, unit_cents').eq('invoice_id', id).order('position')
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
	const lines: LineInput[] = [];
	for (let i = 0; i < d.length; i++) {
		const description = d[i].trim().slice(0, 300);
		if (!description && !(q[i] ?? '').trim() && !(r[i] ?? '').trim()) continue;
		if (!description) return { problem: `Line ${i + 1} needs a description.` };
		const quantity = parseQuantity(q[i]);
		if (quantity === null) return { problem: `Line ${i + 1}: the quantity or hours should be a number like 1 or 7.5.` };
		const unit_cents = parseMoney(r[i]);
		if (unit_cents === null) return { problem: `Line ${i + 1}: the rate should be an amount like 45 or 45.50.` };
		lines.push({ description, quantity, unit_cents });
	}
	if (lines.length > 50) return { problem: 'An invoice can have up to 50 lines.' };
	return { lines };
}

/** Saves a draft: client, dates, GST, notes and all its lines. */
export async function saveDraft(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = String(f.get('id') ?? '');
	const issue_date = String(f.get('issue_date') ?? '');
	const due_date = String(f.get('due_date') ?? '');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(issue_date) || !/^\d{4}-\d{2}-\d{2}$/.test(due_date)) return no('Pick the invoice date and due date.');
	if (due_date < issue_date) return no("The due date can't be before the invoice date.");
	const read = readLines(f);
	if ('problem' in read) return no(read.problem);

	const { data, error } = await db
		.from('invoices')
		.update({ client_id: String(f.get('client_id') ?? ''), issue_date, due_date, gst: f.get('gst') === 'on', notes: text(f, 'notes', 1000) })
		.eq('id', id)
		.eq('status', 'draft')
		.select('id');
	if (error || !data?.length) return no('Could not save. Only a draft can be changed.');

	// Replace the lines (a draft's lines are only ever changed together).
	const del = await db.from('invoice_lines').delete().eq('invoice_id', id);
	if (del.error) return no('Could not save the lines. Try again.');
	if (read.lines.length) {
		const ins = await db.from('invoice_lines').insert(read.lines.map((l, position) => ({ ...l, invoice_id: id, position })));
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
	const id = String(f.get('id') ?? '');
	const status = String(f.get('status') ?? '') as InvoiceStatus;
	if (!['sent', 'paid', 'cancelled'].includes(status)) return no('That status is not allowed.');
	if (status === 'sent') {
		const lines = await db.from('invoice_lines').select('id', { count: 'exact', head: true }).eq('invoice_id', id);
		if (!lines.count) return no('Add at least one line before sending.');
	}
	const { data, error } = await db.from('invoices').update({ status }).eq('id', id).select('id');
	if (error || !data?.length) return no("Could not change that invoice's status.");
	return { ok: true, message: STATUS_MESSAGE[status] ?? 'Saved.' };
}

export async function deleteDraft(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = String(f.get('id') ?? '');
	const { data, error } = await db.from('invoices').delete().eq('id', id).eq('status', 'draft').select('id');
	if (error || !data?.length) return no('Only a draft can be deleted. A sent invoice can be marked cancelled.');
	return { ok: true, message: 'Draft deleted.' };
}
