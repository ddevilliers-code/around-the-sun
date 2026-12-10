// Batch N-4 (Dave, 10 Dec 2026; ADD-LATER 86): the invoice as a real PDF made on the device,
// shared through the phone's own share sheet (or saved on a PC). The app never sends it.
// Made-up invoice data only; no database, no network.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { invoicePdf, pdfFileName, type PdfInvoice } from '../src/lib/invoice-pdf.ts';

const base = (): PdfInvoice => ({
	invoice: { number: 'INV-0042', issue_date: '2026-12-10', due_date: '2026-12-24', gst: true, status: 'sent', notes: 'Thanks for the work.' },
	lines: [
		{ description: 'Made-up design work', quantity: 7.5, unit_cents: 8000, day: '2026-12-01', unit: 'hour' },
		{ description: 'Made-up travel', quantity: 12, unit_cents: 85, unit: 'km' }
	],
	business: { name: 'Made-Up Studio', abn: '51824753556', address: '1 Pretend St\nNowhere NSW 2000', email: 'hello@example.com', phone: '0400 000 000', pay_details: 'BSB 000-000  Account 00000000', payid: 'hello@example.com' },
	client: { name: 'Test Client', company: 'Pretend Pty Ltd', first_name: 'Test', last_name: 'Client', email: 'client@example.com', address: '2 Fake Rd', abn: '' },
	logo: null,
	accent: '#0a7a43'
});

/** Every piece of text drawn in the PDF, in order (pdf-lib writes text as hex strings). */
function textOf(bytes: Uint8Array): string {
	const raw = Buffer.from(bytes).toString('latin1');
	let out = '';
	for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
		let body: string;
		try {
			body = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
		} catch {
			continue;
		}
		for (const t of body.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) out += Buffer.from(t[1], 'hex').toString('latin1') + '\n';
	}
	return out;
}

describe('the invoice PDF', () => {
	it('is a real one-page PDF with the same facts as the printed invoice', async () => {
		const bytes = await invoicePdf(base());
		expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
		const doc = await PDFDocument.load(bytes);
		expect(doc.getPageCount()).toBe(1);
		expect(doc.getTitle()).toBe('Tax invoice INV-0042');
		const text = textOf(bytes);
		for (const want of ['TAX INVOICE', 'INV-0042', '10 Dec 2026', '24 Dec 2026', 'Made-Up Studio', 'ABN 51 824 753 556', 'Pretend Pty Ltd', 'Attn: Test Client', 'Made-up design work', '7.5 hours', '$80.00', '$600.00', '12 km', '$10.20', 'Subtotal', '$610.20', 'GST (10%)', '$61.02', 'Total (incl. GST)', '$671.22', 'Thanks for the work.', 'HOW TO PAY', 'BSB 000-000', 'Reference: INV-0042'])
			expect(text, want).toContain(want);
	});

	it('leaves GST out when the invoice has none, and stamps a paid one', async () => {
		const d = base();
		d.invoice.gst = false;
		d.invoice.status = 'paid';
		const text = textOf(await invoicePdf(d));
		expect(text).toContain('INVOICE');
		expect(text).not.toContain('TAX INVOICE');
		expect(text).not.toContain('GST');
		expect(text).toContain('$610.20');
		expect(text).toContain('PAID');
	});

	it('runs on to more pages for a long invoice, repeating the column headings', async () => {
		const d = base();
		d.lines = Array.from({ length: 90 }, (_, n) => ({ description: `Made-up line ${n + 1}`, quantity: 1, unit_cents: 100 }));
		const bytes = await invoicePdf(d);
		const doc = await PDFDocument.load(bytes);
		expect(doc.getPageCount()).toBeGreaterThan(1);
		const text = textOf(bytes);
		expect(text).toContain('Made-up line 90');
		expect(text.match(/DESCRIPTION/g)!.length).toBe(doc.getPageCount());
		expect(text).toContain('$99.00');
	});

	it('emoji, other alphabets, very long words and a broken logo never stop the PDF', async () => {
		const d = base();
		d.lines[0].description = `Logo 🎨 for 東京 café “quotes” – dash ${'x'.repeat(400)}`;
		d.logo = 'data:image/png;base64,bm90IGEgcGljdHVyZQ==';
		d.accent = 'not a colour';
		const bytes = await invoicePdf(d);
		expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
		expect(textOf(bytes)).toContain('caf');
	});

	it('gives the file a name that is safe on every device', () => {
		expect(pdfFileName('INV-0042', 'Made-Up Studio')).toBe('INV-0042 Made-Up Studio.pdf');
		expect(pdfFileName('INV/0042', '../../etc: "x"')).toBe('INV 0042 .. .. etc x.pdf');
		expect(pdfFileName('', '')).toBe('invoice.pdf');
		expect(pdfFileName('A', 'b'.repeat(300)).length).toBeLessThanOrEqual(84);
	});
});

describe('sharing the PDF (source check)', () => {
	const maker = readFileSync('src/lib/invoice-pdf.ts', 'utf8');
	const page = readFileSync('src/routes/(app)/invoices/[id]/+page.svelte', 'utf8');

	it('the PDF maker talks to nothing: no network, no storage', () => {
		expect(maker).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|supabase/);
	});

	it('the invoice screen shares through the device and never sends by itself', () => {
		expect(page).toMatch(/navigator\.share\(\{ files: \[file\]/);
		expect(page).toMatch(/navigator\.canShare\?\.\(/);
		expect(page).toContain('the app never sends anything by itself');
		// the PDF code is only loaded when the button is pressed
		expect(page).toMatch(/await import\('#lib\/invoice-pdf\.ts'\)/);
		expect(page).not.toMatch(/from 'pdf-lib'/);
		// no form or request carries the file anywhere
		const share = page.slice(page.indexOf('async function sharePdf'), page.indexOf('let copied'));
		expect(share).not.toMatch(/\bfetch\(|method="POST"/);
	});

	it('both buttons wait for unsaved changes to be saved', () => {
		expect(page).toMatch(/disabled=\{dirty \|\| pdfBusy\} onclick=\{sharePdf\}/);
		expect(page).toMatch(/disabled=\{dirty \|\| pdfBusy\} onclick=\{downloadPdf\}/);
	});
});
