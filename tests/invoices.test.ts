// Batch F-0 (Dave, 2 Dec 2026): a simple Invoices tab. Made-up businesses and clients only,
// on the TEST project. The database tests need 0019_invoices.sql run there.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	DEFAULT_EMAIL_TEMPLATE,
	abnProblem,
	fillTemplate,
	formatAbn,
	formatMoney,
	invoiceNumber,
	invoiceTitle,
	invoiceTotals,
	lineCents,
	logoProblem,
	mailtoLink,
	parseMoney,
	parseQuantity
} from '../src/lib/invoices.ts';
import * as inv from '../src/lib/server/invoices.ts';
import { adminClient, ensureTestUsers, signInAs } from './test-supabase.ts';

const form = (fields: Record<string, string | string[]>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
	return f;
};
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const ABN = '51 824 753 556'; // the ATO's published example ABN

describe('Invoice maths (whole cents, never a cent off)', () => {
	it('reads amounts and quantities people type', () => {
		expect(parseMoney('45')).toBe(4500);
		expect(parseMoney('45.5')).toBe(4550);
		expect(parseMoney('$1,200.00')).toBe(120000);
		expect(parseMoney('0.1')).toBe(10);
		for (const bad of ['', 'abc', '1.234', '-5', '1e3']) expect(parseMoney(bad)).toBeNull();
		expect(parseQuantity('7.5')).toBe(7.5);
		for (const bad of ['0', '', '-1', 'two', '1.255']) expect(parseQuantity(bad)).toBeNull();
	});

	it('line amounts and totals are exact, with GST on and off', () => {
		expect(lineCents(7.5, 4500)).toBe(33750);
		expect(lineCents(0.1, 333)).toBe(33); // 33.3c rounds to 33c
		expect(lineCents(3, 1999)).toBe(5997);
		const lines = [
			{ quantity: 7.5, unit_cents: 4500 },
			{ quantity: 1, unit_cents: 2000 }
		];
		expect(invoiceTotals(lines, false)).toEqual({ subtotal: 35750, gst: 0, total: 35750 });
		expect(invoiceTotals(lines, true)).toEqual({ subtotal: 35750, gst: 3575, total: 39325 });
		expect(invoiceTotals([{ quantity: 1, unit_cents: 1005 }], true)).toEqual({ subtotal: 1005, gst: 101, total: 1106 }); // 100.5c rounds up
		expect(invoiceTotals([{ quantity: '2.00', unit_cents: '1000' }], false).total).toBe(2000); // as the database sends them
	});

	it('shows money and titles the Australian way', () => {
		expect(formatMoney(123456)).toBe('$1,234.56');
		expect(formatMoney(5)).toBe('$0.05');
		expect(invoiceTitle(true)).toBe('Tax invoice');
		expect(invoiceTitle(false)).toBe('Invoice');
		expect(invoiceNumber('INV-', 7)).toBe('INV-0007');
	});

	it('checks an ABN with the ATO check digits', () => {
		expect(abnProblem('')).toBeNull();
		expect(abnProblem(ABN)).toBeNull();
		expect(abnProblem('51 824 753 557')).toMatch(/check out/);
		expect(abnProblem('123')).toMatch(/11 digits/);
		expect(formatAbn('51824753556')).toBe(ABN);
	});

	it('a logo must be a small PNG or JPG: never SVG, never too big', () => {
		expect(logoProblem(PNG)).toBeNull();
		expect(logoProblem('data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Pjwvc2NyaXB0Pjwvc3ZnPg==')).toMatch(/PNG or JPG/);
		expect(logoProblem('javascript:alert(1)')).toMatch(/PNG or JPG/);
		expect(logoProblem(`data:image/png;base64,${'A'.repeat(420_000)}`)).toMatch(/too big/);
	});
});

describe('The email draft', () => {
	it('fills in the usual message', () => {
		const text = fillTemplate(DEFAULT_EMAIL_TEMPLATE, { client: 'Sam', number: 'INV-0003', total: '$393.25', due: '16 Dec 2026', business: 'Alice Test Consulting' });
		expect(text).toContain('Hi Sam,');
		expect(text).toContain('invoice INV-0003 for $393.25, due 16 Dec 2026');
		expect(text).toContain('Alice Test Consulting');
		expect(fillTemplate('{unknown} {number}', { client: '', number: 'X', total: '', due: '', business: '' })).toBe('{unknown} X');
	});

	it('the mail link is safely built: special characters encoded, nothing extra can be slipped in', () => {
		const link = mailtoLink('accounts@example.com', 'Invoice #1 & more', 'Line 1\nLine 2 ?cc=x');
		expect(link.startsWith('mailto:accounts@example.com?subject=')).toBe(true);
		expect(link).toContain('Invoice%20%231%20%26%20more');
		expect(link).toContain('Line%201%0D%0ALine%202%20%3Fcc%3Dx');
		expect(link.match(/\?/g)).toHaveLength(1);
		// An address trying to add a hidden copy is dropped, not obeyed.
		expect(mailtoLink('a@example.com?bcc=evil@example.com', 's', 'b').startsWith('mailto:?subject=')).toBe(true);
	});
});

let ids: Record<'alice' | 'bob', string>;
let alice: SupabaseClient;
let bob: SupabaseClient;

async function clearInvoicing() {
	const admin = adminClient();
	for (const t of ['services', 'invoice_lines', 'invoices', 'clients', 'business_profiles']) await admin.from(t).delete().in('user_id', [ids.alice, ids.bob]);
}
const aliceProfile = (extra: Record<string, string> = {}) =>
	form({ name: 'Alice Test Consulting', abn: ABN, email: 'alice@example.com', accent: '#1e6fd9', prefix: 'INV-', next_number: '1', terms_days: '14', logo: 'keep', gst_registered: 'on', ...extra });

async function aliceInvoice() {
	await inv.saveProfile(alice, aliceProfile());
	const c = await inv.addClient(alice, form({ company: 'Example Pty Ltd', email: 'accounts@example.com' }));
	const r = await inv.createInvoice(alice, form({ client_id: c.ok ? c.id! : '' }));
	if (!r.ok) throw new Error(r.message);
	return { invoice: r.id!, client: c.ok ? c.id! : '' };
}

beforeAll(async () => {
	ids = await ensureTestUsers();
	alice = await signInAs('alice');
	bob = await signInAs('bob');
}, 60_000);
beforeEach(clearInvoicing);

describe('Business details and clients', () => {
	it('saves business details, refuses a bad ABN or an SVG logo', async () => {
		expect(await inv.saveProfile(alice, aliceProfile({ abn: '11 111 111 111' }))).toMatchObject({ ok: false });
		expect(await inv.saveProfile(alice, aliceProfile({ logo: 'data:image/svg+xml;base64,PHN2Zz4=' }))).toMatchObject({ ok: false, message: expect.stringMatching(/PNG or JPG/) });
		expect(await inv.saveProfile(alice, aliceProfile({ logo: PNG }))).toMatchObject({ ok: true });
		const p = await inv.loadProfile(alice);
		expect(p).toMatchObject({ name: 'Alice Test Consulting', gst_registered: true, logo: PNG });
		// Saving again without a new picture keeps the logo.
		await inv.saveProfile(alice, aliceProfile({ phone: '0400 000 000' }));
		expect(await inv.loadProfile(alice)).toMatchObject({ phone: '0400 000 000', logo: PNG });
	});

	it('the database itself refuses an SVG logo, even sent directly', async () => {
		await inv.saveProfile(alice, aliceProfile());
		const { error } = await alice.from('business_profiles').update({ logo: 'data:image/svg+xml;base64,PHN2Zz4=' }).eq('user_id', ids.alice);
		expect(error).not.toBeNull();
	});

	it('a client with invoices cannot be removed', async () => {
		const { client } = await aliceInvoice();
		expect(await inv.deleteClient(alice, form({ id: client }))).toMatchObject({ ok: false, message: expect.stringMatching(/has invoices/) });
	});
});

describe('Invoices', () => {
	it('numbers go up by one and never repeat', async () => {
		const first = await aliceInvoice();
		const second = await inv.createInvoice(alice, form({ client_id: first.client }));
		const list = await inv.listInvoices(alice);
		expect(list.map((i) => i.number).sort()).toEqual(['INV-0001', 'INV-0002']);
		expect(second.ok).toBe(true);
		// Setting the counter back to a used number is caught.
		await inv.saveProfile(alice, aliceProfile({ next_number: '2' }));
		expect(await inv.createInvoice(alice, form({ client_id: first.client }))).toMatchObject({ ok: false, message: expect.stringMatching(/already been used/) });
	});

	it('a draft saves its lines and totals add up', async () => {
		const { invoice, client } = await aliceInvoice();
		const r = await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: '2026-12-02', due_date: '2026-12-16', gst: 'on', notes: '', description: ['Support work', 'Travel', ''], quantity: ['7.5', '1', ''], rate: ['45', '20.00', ''] }));
		expect(r).toMatchObject({ ok: true });
		const list = await inv.listInvoices(alice);
		expect(list[0]).toMatchObject({ client: 'Example Pty Ltd', status: 'draft', total: 39325 });
		expect(await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: '2026-12-02', due_date: '2026-12-16', description: ['x'], quantity: ['1'], rate: ['lots'] }))).toMatchObject({ ok: false });
	});

	it('once sent: frozen (details copied on), can only be paid or cancelled, never deleted', async () => {
		const { invoice, client } = await aliceInvoice();
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'sent' }))).toMatchObject({ ok: false, message: expect.stringMatching(/at least one line/) });
		await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: '2026-12-02', due_date: '2026-12-16', description: 'Support work', quantity: '2', rate: '50' }));
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'sent' }))).toMatchObject({ ok: true });

		const one = await inv.loadInvoice(alice, invoice);
		expect(one.invoice?.snapshot?.business?.name).toBe('Alice Test Consulting');
		expect(one.invoice?.snapshot?.client?.name).toBe('Example Pty Ltd');
		expect(one.invoice?.sent_at).toBeTruthy();

		// Changing your details later doesn't rewrite the sent invoice.
		await inv.saveProfile(alice, aliceProfile({ name: 'Renamed Pty Ltd', next_number: '50' }));
		expect((await inv.loadInvoice(alice, invoice)).invoice?.snapshot?.business?.name).toBe('Alice Test Consulting');

		// Content, lines and deleting are all refused, straight at the database too.
		expect(await inv.saveDraft(alice, form({ id: invoice, client_id: client, issue_date: '2026-12-02', due_date: '2026-12-16', description: 'More', quantity: '9', rate: '99' }))).toMatchObject({ ok: false });
		expect((await alice.from('invoices').update({ notes: 'changed' }).eq('id', invoice)).error).not.toBeNull();
		expect((await alice.from('invoice_lines').insert({ invoice_id: invoice, description: 'sneaky', quantity: 1, unit_cents: 100 })).error).not.toBeNull();
		await alice.from('invoice_lines').update({ unit_cents: 1 }).eq('invoice_id', invoice);
		await alice.from('invoice_lines').delete().eq('invoice_id', invoice);
		expect((await inv.loadInvoice(alice, invoice)).lines).toMatchObject([{ description: 'Support work', unit_cents: 5000 }]);
		expect(await inv.deleteDraft(alice, form({ id: invoice }))).toMatchObject({ ok: false });

		// Allowed moves only.
		expect((await alice.from('invoices').update({ status: 'draft' }).eq('id', invoice)).error).not.toBeNull();
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'paid' }))).toMatchObject({ ok: true });
		expect(await inv.owedCents(await inv.listInvoices(alice))).toBe(0);
		expect(await inv.setStatus(alice, form({ id: invoice, status: 'sent' }))).toMatchObject({ ok: true });
		expect(inv.owedCents(await inv.listInvoices(alice))).toBe(10000);
	});

	it('a draft can be deleted', async () => {
		const { invoice } = await aliceInvoice();
		expect(await inv.deleteDraft(alice, form({ id: invoice }))).toMatchObject({ ok: true });
		expect(await inv.listInvoices(alice)).toEqual([]);
	});
});

describe("Guardrail 7 for invoicing: Bob can't see or touch Alice's", () => {
	it('Bob sees none of it and can change none of it', async () => {
		const { invoice, client } = await aliceInvoice();
		for (const t of ['business_profiles', 'clients', 'invoices', 'invoice_lines']) {
			const { data } = await bob.from(t).select('*');
			expect(data, t).toEqual([]);
		}
		expect((await bob.from('invoices').update({ notes: 'hacked' }).eq('id', invoice).select()).data ?? []).toEqual([]);
		expect((await bob.from('invoices').delete().eq('id', invoice).select()).data ?? []).toEqual([]);
		expect((await bob.from('clients').update({ name: 'hacked' }).eq('id', client).select()).data ?? []).toEqual([]);
		expect((await bob.from('business_profiles').update({ name: 'hacked' }).eq('user_id', ids.alice).select()).data ?? []).toEqual([]);
		// Bob can't bill Alice's client, or add a line to Alice's invoice.
		await inv.saveProfile(bob, form({ name: 'Bob Test', accent: '#000000', prefix: 'B-', next_number: '1', terms_days: '7', logo: 'keep' }));
		expect(await inv.createInvoice(bob, form({ client_id: client }))).toMatchObject({ ok: false });
		expect((await bob.from('invoice_lines').insert({ invoice_id: invoice, description: 'x', quantity: 1, unit_cents: 1 })).error).not.toBeNull();
		expect((await inv.loadProfile(alice))?.name).toBe('Alice Test Consulting');
		expect((await inv.loadInvoice(alice, invoice)).invoice?.notes).toBe('');
	});
});
