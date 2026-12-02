// Batch F-1 (Dave, 2 Dec 2026): invoicing, properly. Made-up businesses, clients and shifts
// only, on the TEST project. The database tests need 0020_invoicing_more.sql run there.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	clientDisplay,
	clientLabel,
	csvCell,
	dueDateFor,
	financialYear,
	fyLabel,
	gmailLink,
	greetingName,
	mailLink,
	outlookLink,
	overdueDays,
	quantityLabel,
	taxYearCsv,
	taxYearSummary,
	taxYears,
	type InvoiceMoney
} from '../src/lib/invoices.ts';
import * as inv from '../src/lib/server/invoices.ts';
import { todayFor } from '../src/lib/server/tasks.ts';
import { adminClient, ensureTestUsers, signInAs } from './test-supabase.ts';

const form = (fields: Record<string, string | string[]>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
	return f;
};

describe('Client names', () => {
	it('a company shows "Attn: First Last"; a person shows just their name', () => {
		const company = { company: 'Acme Pty Ltd', first_name: 'Jane', last_name: 'Citizen', name: 'Acme Pty Ltd' };
		const person = { company: '', first_name: 'Sam', last_name: 'Example', name: 'Sam Example' };
		expect(clientDisplay(company)).toEqual({ main: 'Acme Pty Ltd', attn: 'Jane Citizen' });
		expect(clientDisplay(person)).toEqual({ main: 'Sam Example', attn: '' });
		expect(clientLabel(company)).toBe('Acme Pty Ltd (Jane Citizen)');
		expect(clientLabel(person)).toBe('Sam Example');
	});

	it('the email says "Hi {first name}"; old invoices (name only) still work', () => {
		expect(greetingName({ first_name: 'Jane', last_name: 'Citizen', company: 'Acme' })).toBe('Jane');
		expect(greetingName({ first_name: '', last_name: '', company: 'Acme Pty Ltd' })).toBe('Acme Pty Ltd');
		expect(greetingName({ name: 'Old Client Pty Ltd' })).toBe('Old Client Pty Ltd');
		expect(clientDisplay({ name: 'Old Client Pty Ltd' })).toEqual({ main: 'Old Client Pty Ltd', attn: '' });
		expect(clientDisplay(null)).toEqual({ main: '', attn: '' });
	});
});

describe('Units, due dates, overdue and tax years', () => {
	it('shows quantities with their unit', () => {
		expect(quantityLabel(7.5, 'hour')).toBe('7.5 hours');
		expect(quantityLabel(1, 'hour')).toBe('1 hour');
		expect(quantityLabel(12, 'km')).toBe('12 km');
		expect(quantityLabel(3, '')).toBe('3');
	});

	it('works out the due date from your terms', () => {
		expect(dueDateFor('2026-12-02', 'days', 14)).toBe('2026-12-16');
		expect(dueDateFor('2026-12-02', 'days', 0)).toBe('2026-12-02');
		expect(dueDateFor('2026-12-02', 'month_end', 0)).toBe('2026-12-31');
		expect(dueDateFor('2026-12-02', 'next_month_end', 0)).toBe('2027-01-31');
		expect(dueDateFor('2028-01-31', 'next_month_end', 0)).toBe('2028-02-29'); // a leap year
	});

	it('only a sent invoice past its due date is overdue', () => {
		expect(overdueDays({ status: 'sent', due_date: '2026-12-01' }, '2026-12-06')).toBe(5);
		expect(overdueDays({ status: 'sent', due_date: '2026-12-06' }, '2026-12-06')).toBe(0);
		expect(overdueDays({ status: 'paid', due_date: '2026-11-01' }, '2026-12-06')).toBe(0);
		expect(overdueDays({ status: 'draft', due_date: '2026-11-01' }, '2026-12-06')).toBe(0);
	});

	it('splits financial years at 30 June / 1 July', () => {
		expect(financialYear('2026-06-30')).toBe(2025);
		expect(financialYear('2026-07-01')).toBe(2026);
		expect(fyLabel(2026)).toBe('2026–27');
		expect(fyLabel(2099)).toBe('2099–00');
	});

	it('tax-year totals: invoiced by invoice date, received by the date the money arrived', () => {
		const m = (o: Partial<InvoiceMoney>): InvoiceMoney => ({
			number: 'INV-0001', client: 'C', issue_date: '2026-06-20', due_date: '2026-07-04', status: 'sent', paid_on: null, subtotal: 10000, gst: 0, total: 10000, ...o
		});
		const list = [
			m({ number: 'INV-0001', status: 'paid', paid_on: '2026-07-02' }), // dated 2025–26, paid 2026–27
			m({ number: 'INV-0002', issue_date: '2026-08-01', total: 5000, subtotal: 5000 }), // 2026–27, still owed
			m({ number: 'INV-0003', issue_date: '2026-08-02', status: 'cancelled' }),
			m({ number: 'INV-0004', issue_date: '2026-08-03', status: 'draft' })
		];
		expect(taxYearSummary(list, 2025)).toMatchObject({ count: 1, invoiced: 10000, received: 0, owing: 0 });
		expect(taxYearSummary(list, 2026)).toMatchObject({ count: 1, invoiced: 5000, received: 10000, owing: 5000 });
		expect(taxYears(list, 2026)).toEqual([2026, 2025]);
		const csv = taxYearCsv(list, 2026).trim().split('\r\n');
		expect(csv[0]).toBe('Number,Client,Invoice date,Due date,Status,Paid on,Subtotal,GST,Total');
		// The paid one (dated last year, paid this year), the owed one and the cancelled one: never drafts.
		expect(csv.slice(1).map((r) => r.split(',')[0])).toEqual(['INV-0001', 'INV-0002', 'INV-0003']);
		expect(csv[2]).toBe('INV-0002,C,2026-08-01,2026-07-04,Sent,,50,0,50');
	});

	it('a spreadsheet cell can never become a formula', () => {
		expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
		expect(csvCell('+61 400')).toBe("'+61 400");
		expect(csvCell('-5')).toBe("'-5");
		expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
		expect(csvCell('Acme, Pty Ltd')).toBe('"Acme, Pty Ltd"');
		expect(csvCell(-5)).toBe('-5'); // real numbers stay numbers
		expect(csvCell(null)).toBe('');
	});
});

describe('Opening the email in Gmail or Outlook', () => {
	it('builds safe Gmail and Outlook.com draft links', () => {
		const g = new URL(gmailLink('accounts@example.com', 'Invoice INV-0001 & more', 'Hi Jane,\n\n$393.25 due #soon'));
		expect(g.origin).toBe('https://mail.google.com');
		expect(g.searchParams.get('view')).toBe('cm');
		expect(g.searchParams.get('to')).toBe('accounts@example.com');
		expect(g.searchParams.get('su')).toBe('Invoice INV-0001 & more');
		expect(g.searchParams.get('body')).toBe('Hi Jane,\n\n$393.25 due #soon');
		expect(g.search).not.toContain('+'); // spaces as %20, so no mail app shows "+"

		const o = new URL(outlookLink('accounts@example.com', 'S', 'B'));
		expect(o.origin).toBe('https://outlook.live.com');
		expect(o.searchParams.get('to')).toBe('accounts@example.com');
		expect(o.searchParams.get('subject')).toBe('S');
	});

	it('an address hiding extra recipients is dropped, not obeyed', () => {
		for (const bad of ['a@example.com?bcc=evil@example.com', 'a@example.com,evil@example.com', 'a@example.com&cc=evil@example.com']) {
			expect(new URL(gmailLink(bad, 's', 'b')).searchParams.get('to')).toBe('');
			expect(new URL(outlookLink(bad, 's', 'b')).searchParams.get('to')).toBe('');
		}
		expect(new URL(gmailLink('a@example.com', 's', 'b&bcc=evil@example.com')).searchParams.get('bcc')).toBeNull();
		expect(mailLink('app', 'a@example.com', 's', 'b').startsWith('mailto:a@example.com?')).toBe(true);
	});
});

// ---- the database (TEST project) ------------------------------------------------------

let ids: Record<'alice' | 'bob', string>;
let alice: SupabaseClient;
let bob: SupabaseClient;
let today: string;

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function clearAll() {
	const admin = adminClient();
	for (const t of ['services', 'invoice_lines', 'invoices', 'clients', 'business_profiles']) await admin.from(t).delete().in('user_id', [ids.alice, ids.bob]);
	if (made.length) await admin.from('work_blocks').delete().in('id', made.splice(0));
}
/** Work blocks this file made (so other files' and demo blocks are left alone). */
const made: string[] = [];
const mine = (list: inv.BillableBlock[] | null) => (list ?? []).map((b) => b.id).filter((id) => made.includes(id));

const profile = (extra: Record<string, string> = {}) =>
	form({ name: 'Alice Test Consulting', abn: '51 824 753 556', accent: '#1e6fd9', prefix: 'INV-', next_number: '1', terms_days: '14', terms_rule: 'days', logo: 'keep', ...extra });

async function setUp() {
	await inv.saveProfile(alice, profile());
	const c = await inv.addClient(alice, form({ first_name: 'Jane', last_name: 'Citizen', company: 'Example Care Pty Ltd', email: 'accounts@example.com' }));
	if (!c.ok) throw new Error(c.message);
	const r = await inv.createInvoice(alice, form({ client_id: c.id! }));
	if (!r.ok) throw new Error(r.message);
	return { client: c.id!, invoice: r.id! };
}

async function categoryOf(c: SupabaseClient) {
	return ((await c.from('categories').select('id').limit(1).single()).data as { id: string }).id;
}

/** Made-up work blocks (9:00–16:20, a shift unless said otherwise). */
async function block(c: SupabaseClient, day: string, fields: Record<string, unknown> = {}) {
	const who = c === alice ? ids.alice : ids.bob;
	const r = await adminClient()
		.from('work_blocks')
		.insert({ user_id: who, kind: 'shift', title: 'F1 test shift', category_id: await categoryOf(c), day, starts: '09:00', ends: '16:20', ...fields })
		.select('id')
		.single();
	if (r.error) throw new Error(r.error.message);
	made.push(r.data.id);
	return r.data.id as string;
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
	today = await todayFor(alice);
}, 60_000);
beforeEach(clearAll);
afterAll(clearAll);

describe('Clients with first and last names (database)', () => {
	it('saves first, last and company; "name" is built from them', async () => {
		await inv.saveProfile(alice, profile());
		expect(await inv.addClient(alice, form({ last_name: 'Only', email: '' }))).toMatchObject({ ok: false, message: expect.stringMatching(/first name, or a company/) });
		const person = await inv.addClient(alice, form({ first_name: ' Sam ', last_name: 'Example' }));
		const company = await inv.addClient(alice, form({ first_name: 'Jane', last_name: 'Citizen', company: 'Example Care Pty Ltd' }));
		expect(person.ok && company.ok).toBe(true);
		const list = await inv.loadClients(alice);
		expect(list.find((c) => c.id === (person.ok ? person.id : ''))).toMatchObject({ first_name: 'Sam', last_name: 'Example', company: '', name: 'Sam Example' });
		expect(list.find((c) => c.id === (company.ok ? company.id : ''))).toMatchObject({ name: 'Example Care Pty Ltd', first_name: 'Jane' });

		// Even sent straight to the database, "name" follows the parts.
		await alice.from('clients').update({ company: '', name: 'ignored' }).eq('id', company.ok ? company.id! : '');
		expect((await inv.loadClients(alice)).find((c) => c.first_name === 'Jane')?.name).toBe('Jane Citizen');
	});

	it('an old backup row (name only) keeps its name', async () => {
		const r = await adminClient().from('clients').insert({ user_id: ids.alice, name: 'Old Style Pty Ltd' }).select('name, company').single();
		expect(r.data).toEqual({ name: 'Old Style Pty Ltd', company: '' });
	});

	it('a sent invoice keeps the names it was sent with', async () => {
		const { invoice, client } = await setUp();
		await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: today, due_date: today, description: 'Support work', quantity: '1', rate: '45' }));
		await inv.setStatus(alice, form({ id: invoice, status: 'sent' }));
		await inv.updateClient(alice, form({ id: client, first_name: 'Changed', last_name: 'Person', company: '' }));
		const snap = (await inv.loadInvoice(alice, invoice)).invoice?.snapshot?.client;
		expect(clientDisplay(snap)).toEqual({ main: 'Example Care Pty Ltd', attn: 'Jane Citizen' });
		expect(greetingName(snap)).toBe('Jane');
	});
});

describe('Saved services and rates', () => {
	it('add, change and remove; bad rates refused; Bob sees none of them', async () => {
		expect(await inv.addService(alice, form({ name: 'Support work', unit: 'hour', rate: '45' }))).toMatchObject({ ok: true });
		expect(await inv.addService(alice, form({ name: 'Travel', unit: 'km', rate: '0.88' }))).toMatchObject({ ok: true });
		expect(await inv.addService(alice, form({ name: 'Bad', unit: 'hour', rate: 'lots' }))).toMatchObject({ ok: false });
		expect(await inv.addService(alice, form({ name: 'Bad', unit: 'parsec', rate: '1' }))).toMatchObject({ ok: false });
		const list = await inv.loadServices(alice);
		expect(list.map((s) => [s.name, s.unit, s.unit_cents])).toEqual([
			['Support work', 'hour', 4500],
			['Travel', 'km', 88]
		]);
		expect(await inv.updateService(alice, form({ id: list[0].id, name: 'Support work', unit: 'hour', rate: '47.50' }))).toMatchObject({ ok: true });
		expect((await inv.loadServices(alice))[0].unit_cents).toBe(4750);

		// Guardrail 7: Bob can't see, change or remove Alice's.
		expect((await bob.from('services').select('*')).data).toEqual([]);
		expect((await bob.from('services').update({ unit_cents: 1 }).eq('id', list[0].id).select()).data ?? []).toEqual([]);
		expect(await inv.deleteService(bob, form({ id: list[0].id }))).toMatchObject({ ok: false });
		expect(await inv.deleteService(alice, form({ id: list[1].id }))).toMatchObject({ ok: true });
		expect(await inv.loadServices(alice)).toHaveLength(1);
	});
});

describe('Bill my shifts', () => {
	it('lists only your own past, unbilled, not-deleted blocks', async () => {
		const past = await block(alice, addDays(today, -3), { done_at: new Date().toISOString() });
		await block(alice, addDays(today, 2)); // future: not billable yet
		await block(alice, addDays(today, -2), { deleted_at: new Date().toISOString() });
		await block(bob, addDays(today, -3));
		const list = await inv.billableBlocks(alice, addDays(today, -7), addDays(today, 7));
		expect(mine(list)).toEqual([past]);
		expect(list?.find((b) => b.id === past)).toMatchObject({ minutes: 440, done: true });
		expect(await inv.billableBlocks(alice, 'nonsense', today)).toEqual([]);
	});

	it('adds hours × rate with the date; a shift can be billed only once (until cancelled)', async () => {
		const { invoice, client } = await setUp();
		await inv.addService(alice, form({ name: 'Support work', unit: 'hour', rate: '45' }));
		const svc = (await inv.loadServices(alice))[0].id;
		const day = addDays(today, -1);
		const shift = await block(alice, day, { title: 'Support work' });

		expect(await inv.billShifts(alice, form({ id: invoice, service_id: svc, block: shift }))).toMatchObject({ ok: true });
		const lines = (await inv.loadInvoice(alice, invoice)).lines!;
		// 9:00–16:20 = 7 h 20 min = 7.33 h × $45 = $329.85
		expect(lines).toMatchObject([{ description: 'Support work', quantity: 7.33, unit_cents: 4500, unit: 'hour', day, block_id: shift }]);
		expect((await inv.listInvoices(alice))[0].total).toBe(32985);

		// Saving the draft keeps the link to the shift.
		const keep = { id: invoice, client_id: client, issue_date: today, due_date: today, description: 'Support work', quantity: '7.33', rate: '45', day, unit: 'hour', block_id: shift };
		expect(await inv.saveDraft(alice, form(keep))).toMatchObject({ ok: true });

		// It's gone from the list, and a second invoice can't take it (even straight at the database).
		expect(mine(await inv.billableBlocks(alice, addDays(today, -7), today))).toEqual([]);
		const second = await inv.createInvoice(alice, form({ client_id: client }));
		expect(await inv.billShifts(alice, form({ id: second.ok ? second.id! : '', service_id: svc, block: shift }))).toMatchObject({ ok: false, message: expect.stringMatching(/already on another invoice/) });
		const direct = await alice.from('invoice_lines').insert({ invoice_id: second.ok ? second.id : '', description: 'x', quantity: 1, unit_cents: 1, block_id: shift });
		expect(direct.error).not.toBeNull();

		// Cancelling the first invoice frees the shift again.
		await inv.setStatus(alice, form({ id: invoice, status: 'sent' }));
		await inv.setStatus(alice, form({ id: invoice, status: 'cancelled' }));
		expect(mine(await inv.billableBlocks(alice, addDays(today, -7), today))).toEqual([shift]);
		expect(await inv.billShifts(alice, form({ id: second.ok ? second.id! : '', service_id: svc, block: shift }))).toMatchObject({ ok: true });
	});

	it("Bob can't bill Alice's shifts", async () => {
		const shift = await block(alice, addDays(today, -1));
		await inv.saveProfile(bob, form({ name: 'Bob Test', accent: '#000000', prefix: 'B-', next_number: '1', terms_days: '7', terms_rule: 'days', logo: 'keep' }));
		const bc = await inv.addClient(bob, form({ first_name: 'Bobs', last_name: 'Client' }));
		const bi = await inv.createInvoice(bob, form({ client_id: bc.ok ? bc.id! : '' }));
		await inv.addService(bob, form({ name: 'Work', unit: 'hour', rate: '10' }));
		const svc = (await inv.loadServices(bob))[0].id;
		expect((await inv.billableBlocks(bob, addDays(today, -7), today))?.map((b) => b.id)).not.toContain(shift);
		expect(await inv.billShifts(bob, form({ id: bi.ok ? bi.id! : '', service_id: svc, block: shift }))).toMatchObject({ ok: false });
		const direct = await bob.from('invoice_lines').insert({ invoice_id: bi.ok ? bi.id : '', description: 'x', quantity: 1, unit_cents: 1, block_id: shift });
		expect(direct.error).not.toBeNull();
	});
});

describe('Bill again, paid date, default notes and due-date choices', () => {
	it('Bill again: a new draft with the next number, same lines and notes, no dates or shifts', async () => {
		const { invoice, client } = await setUp();
		const shift = await block(alice, addDays(today, -1));
		await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: today, due_date: today, notes: 'Thanks!', description: ['Support work', 'Travel'], quantity: ['7.5', '12'], rate: ['45', '0.88'], day: [addDays(today, -1), ''], unit: ['hour', 'km'], block_id: [shift, ''] }));
		await inv.setStatus(alice, form({ id: invoice, status: 'sent' }));
		const again = await inv.billAgain(alice, form({ id: invoice }));
		expect(again).toMatchObject({ ok: true });
		const copy = await inv.loadInvoice(alice, again.ok ? again.id! : '');
		expect(copy.invoice).toMatchObject({ number: 'INV-0002', status: 'draft', notes: 'Thanks!', issue_date: today, client_id: client });
		expect(copy.lines?.map((l) => [l.description, l.quantity, l.unit, l.day, l.block_id])).toEqual([
			['Support work', 7.5, 'hour', null, null],
			['Travel', 12, 'km', null, null]
		]);
	});

	it('the paid date: chosen when marking paid, never in the future, cleared if not paid after all', async () => {
		const { invoice, client } = await setUp();
		await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: today, due_date: today, description: 'Work', quantity: '1', rate: '100' }));
		await inv.setStatus(alice, form({ id: invoice, status: 'sent' }));
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'paid', paid_on: addDays(today, 1) }))).toMatchObject({ ok: false, message: expect.stringMatching(/future/) });
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'paid', paid_on: addDays(today, -2) }))).toMatchObject({ ok: true });
		expect((await inv.loadInvoice(alice, invoice)).invoice?.paid_on).toBe(addDays(today, -2));
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'sent' }))).toMatchObject({ ok: true });
		expect((await inv.loadInvoice(alice, invoice)).invoice?.paid_on).toBeNull();
		// The database won't keep a paid date on an unpaid invoice, even sent directly.
		await alice.from('invoices').update({ paid_on: today }).eq('id', invoice);
		expect((await inv.loadInvoice(alice, invoice)).invoice?.paid_on).toBeNull();
	});

	it('new invoices get your usual notes and the due date from your terms', async () => {
		await inv.saveProfile(alice, profile({ terms_rule: 'month_end', default_notes: 'Thanks for your business.' }));
		expect(await inv.saveProfile(alice, profile({ terms_rule: 'whenever' }))).toMatchObject({ ok: false });
		const c = await inv.addClient(alice, form({ first_name: 'Sam', last_name: 'Example' }));
		const r = await inv.createInvoice(alice, form({ client_id: c.ok ? c.id! : '' }));
		const one = await inv.loadInvoice(alice, r.ok ? r.id! : '');
		expect(one.invoice).toMatchObject({ notes: 'Thanks for your business.', due_date: dueDateFor(today, 'month_end', 0) });
	});

	it('the invoice list carries what the overdue and tax-year views need', async () => {
		const { invoice, client } = await setUp();
		await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: addDays(today, -20), due_date: addDays(today, -6), description: 'Work', quantity: '2', rate: '50' }));
		await inv.setStatus(alice, form({ id: invoice, status: 'sent' }));
		const [i] = await inv.listInvoices(alice);
		expect(i).toMatchObject({ client: 'Example Care Pty Ltd (Jane Citizen)', subtotal: 10000, gst: 0, total: 10000, paid_on: null });
		expect(overdueDays(i, today)).toBe(6);
		expect(taxYearCsv(await inv.listInvoices(alice), financialYear(addDays(today, -20)))).toContain('INV-0001,Example Care Pty Ltd (Jane Citizen)');
	});
});
