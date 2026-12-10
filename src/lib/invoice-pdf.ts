// Batch N-4 (ADD-LATER 86): the invoice as a real PDF file, made on your own device.
// Plain code, no AI, no service: nothing leaves the phone or PC until YOU share or attach it.
// Uses the free pdf-lib add-on (approved by Dave, 10 Dec 2026). Same content as the
// printable page: (print)/invoices/[id]/print.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { clientDisplay, formatAbn, formatMoney, invoiceTitle, invoiceTotals, lineCents, longDate, payidLine, quantityLabel } from './invoices.ts';

export interface PdfInvoice {
	invoice: { number: string; issue_date: string; due_date: string; gst: boolean; status: string; notes?: string | null };
	lines: { description: string; quantity: number | string; unit_cents: number | string; day?: string | null; unit?: string | null }[];
	business: { name: string; abn?: string; address?: string; email?: string; phone?: string; pay_details?: string; payid?: string };
	client: { name: string; company?: string; first_name?: string; last_name?: string; email?: string; address?: string; abn?: string };
	/** A PNG or JPG data address (Business details), or null. */
	logo: string | null;
	/** '#rrggbb' */
	accent: string;
}

/** "INV-0042 Acme Pty Ltd.pdf": safe on every phone and PC. */
export function pdfFileName(number: string, business: string): string {
	const clean = (s: string) => s.replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim();
	const name = [clean(number), clean(business)].filter(Boolean).join(' ').slice(0, 80).trim();
	return `${name || 'invoice'}.pdf`;
}

const A4: [number, number] = [595.28, 841.89];
const M = 48; // page margin, in points
const W = A4[0] - M * 2;

const hex = (h: string) => {
	const m = /^#([0-9a-f]{6})$/i.exec(h);
	const n = parseInt(m ? m[1] : '1e6fd9', 16);
	return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const INK = rgb(0.07, 0.07, 0.07);
const MUTED = rgb(0.4, 0.4, 0.4);
const LINE = rgb(0.89, 0.89, 0.89);
const SOFT = rgb(0.96, 0.97, 0.98);
const WHITE = rgb(1, 1, 1);

export async function invoicePdf(d: PdfInvoice): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const bold = await doc.embedFont(StandardFonts.HelveticaBold);
	const accent = hex(d.accent);
	const title = invoiceTitle(d.invoice.gst);
	doc.setTitle(`${title} ${d.invoice.number}`);
	if (d.business.name) doc.setAuthor(d.business.name);

	// The built-in PDF letters cover Western European text. Anything else (emoji, other
	// alphabets) becomes "?" instead of breaking the file.
	const known = new Set(font.getCharacterSet());
	const safe = (s: unknown) =>
		Array.from(String(s ?? '').replace(/\t/g, ' '))
			.map((ch) => (ch === '\n' || known.has(ch.codePointAt(0)!) ? ch : '?'))
			.join('');

	/** Breaks text into lines that fit a width (keeps your own line breaks). */
	const wrap = (text: string, f: PDFFont, size: number, width: number): string[] => {
		const out: string[] = [];
		for (const para of safe(text).split(/\r?\n/)) {
			let line = '';
			for (let word of para.split(' ')) {
				// A single word wider than the column is cut to fit.
				while (f.widthOfTextAtSize(word, size) > width) {
					let n = word.length - 1;
					while (n > 1 && f.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
					if (line) out.push(line);
					out.push(word.slice(0, n));
					line = '';
					word = word.slice(n);
				}
				const next = line ? `${line} ${word}` : word;
				if (f.widthOfTextAtSize(next, size) > width && line) {
					out.push(line);
					line = word;
				} else line = next;
			}
			out.push(line);
		}
		return out;
	};

	let page: PDFPage = doc.addPage(A4);
	let y = A4[1] - M;
	const text = (s: string, x: number, yy: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb> } = {}) =>
		page.drawText(safe(s).replace(/\n/g, ' '), { x, y: yy, font: o.f ?? font, size: o.size ?? 10, color: o.color ?? INK });
	const right = (s: string, xRight: number, yy: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb> } = {}) =>
		text(s, xRight - (o.f ?? font).widthOfTextAtSize(safe(s), o.size ?? 10), yy, o);
	/** Starts a new page when fewer than `h` points are left. True if it did. */
	const need = (h: number) => {
		if (y - h >= M) return false;
		page = doc.addPage(A4);
		y = A4[1] - M;
		return true;
	};
	/** A block of wrapped text at the left margin; moves down the page as it goes. */
	const block = (s: string, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; width?: number } = {}) => {
		const size = o.size ?? 10;
		for (const l of wrap(s, o.f ?? font, size, o.width ?? W)) {
			need(size + 4);
			y -= size + 3;
			text(l, o.x ?? M, y, o);
		}
	};
	const label = (s: string) => {
		need(30);
		y -= 12;
		text(s.toUpperCase(), M, y, { f: bold, size: 8, color: accent });
	};

	// ---- top: your business on the left, the title and dates on the right ----
	const top = y;
	let logo: PDFImage | null = null;
	const m = d.logo ? /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(d.logo) : null;
	if (m) {
		try {
			const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
			logo = m[1].toLowerCase() === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
		} catch {
			logo = null; // a logo that can't be read is left out; the invoice still gets made
		}
	}
	if (logo) {
		const s = Math.min(140 / logo.width, 56 / logo.height, 1);
		y -= logo.height * s;
		page.drawImage(logo, { x: M, y, width: logo.width * s, height: logo.height * s });
		y -= 6;
	}
	const half = W / 2 - 10;
	if (d.business.name) block(d.business.name, { f: bold, size: 11, width: half });
	if (d.business.abn) block(`ABN ${formatAbn(d.business.abn)}`, { width: half });
	if (d.business.address) block(d.business.address, { width: half });
	if (d.business.email) block(d.business.email, { width: half });
	if (d.business.phone) block(d.business.phone, { width: half });
	const leftEnd = y;

	const R = A4[0] - M;
	let ry = top - 20;
	right(title.toUpperCase(), R, ry, { f: bold, size: 20, color: accent });
	ry -= 8;
	for (const [k, v] of [
		['Number', d.invoice.number],
		['Date', longDate(d.invoice.issue_date)],
		['Due', longDate(d.invoice.due_date)]
	]) {
		ry -= 14;
		right(v, R, ry);
		right(k, R - 90, ry, { color: MUTED });
	}
	if (d.invoice.status === 'paid' || d.invoice.status === 'cancelled') {
		const paid = d.invoice.status === 'paid';
		const colour = paid ? rgb(0.12, 0.54, 0.3) : rgb(0.7, 0.15, 0.12);
		const word = paid ? 'PAID' : 'CANCELLED';
		const w = bold.widthOfTextAtSize(word, 11) + 16;
		ry -= 26;
		page.drawRectangle({ x: R - w, y: ry - 5, width: w, height: 20, borderColor: colour, borderWidth: 1.5 });
		text(word, R - w + 8, ry, { f: bold, size: 11, color: colour });
	}
	y = Math.min(leftEnd, ry) - 14;
	page.drawRectangle({ x: M, y, width: W, height: 2.5, color: accent });

	// ---- who it's for ----
	y -= 8;
	const billTo = clientDisplay(d.client);
	label('Bill to');
	if (billTo.main) block(billTo.main, { f: bold });
	if (billTo.attn) block(`Attn: ${billTo.attn}`);
	if (d.client.abn) block(`ABN ${formatAbn(d.client.abn)}`);
	if (d.client.address) block(d.client.address);
	if (d.client.email) block(d.client.email);

	// ---- the lines ----
	const dated = d.lines.some((l) => l.day);
	const cDate = M + 6;
	const cDesc = dated ? M + 78 : M + 6;
	const cAmount = R - 6;
	const cRate = cAmount - 78;
	const cQty = cRate - 70;
	const descW = cQty - 62 - cDesc;
	const head = () => {
		y -= 20;
		page.drawRectangle({ x: M, y, width: W, height: 20, color: accent });
		const o = { f: bold, size: 8, color: WHITE };
		if (dated) text('DATE', cDate, y + 6.5, o);
		text('DESCRIPTION', cDesc, y + 6.5, o);
		right('QTY', cQty, y + 6.5, o);
		right('RATE', cRate, y + 6.5, o);
		right('AMOUNT', cAmount, y + 6.5, o);
	};
	y -= 16;
	need(60);
	head();
	for (const l of d.lines) {
		const rows = wrap(l.description, font, 10, descW);
		const h = rows.length * 13 + 9;
		if (need(h + 4)) head();
		const first = y - 15;
		if (dated && l.day) text(longDate(l.day), cDate, first, { size: 9 });
		rows.forEach((r, n) => text(r, cDesc, first - n * 13));
		right(quantityLabel(Number(l.quantity), l.unit), cQty, first);
		right(formatMoney(Number(l.unit_cents)), cRate, first);
		right(formatMoney(lineCents(Number(l.quantity), Number(l.unit_cents))), cAmount, first);
		y -= h;
		page.drawLine({ start: { x: M, y }, end: { x: R, y }, thickness: 0.6, color: LINE });
	}

	// ---- totals ----
	const t = invoiceTotals(d.lines, d.invoice.gst);
	need(70);
	y -= 8;
	if (d.invoice.gst) {
		for (const [k, v] of [
			['Subtotal', formatMoney(t.subtotal)],
			['GST (10%)', formatMoney(t.gst)]
		]) {
			y -= 15;
			right(k, cRate, y, { color: MUTED });
			right(v, cAmount, y);
		}
		y -= 6;
	}
	page.drawLine({ start: { x: cRate - 110, y: y - 2 }, end: { x: R, y: y - 2 }, thickness: 1.5, color: accent });
	y -= 20;
	right(`Total${d.invoice.gst ? ' (incl. GST)' : ''}`, cRate, y, { f: bold, size: 12 });
	right(formatMoney(t.total), cAmount, y, { f: bold, size: 12 });

	// ---- notes and how to pay ----
	if (d.invoice.notes?.trim()) {
		y -= 14;
		block(d.invoice.notes.trim());
	}
	const payid = payidLine(d.business.payid, d.invoice.number);
	if (d.business.pay_details || payid) {
		const lines = [...(d.business.pay_details ? wrap(d.business.pay_details, font, 10, W - 24) : []), ...(payid ? wrap(payid, font, 10, W - 24) : [])];
		const h = lines.length * 13 + 30;
		y -= 18;
		need(h);
		page.drawRectangle({ x: M, y: y - h, width: W, height: h, color: SOFT });
		page.drawRectangle({ x: M, y: y - h, width: 2.5, height: h, color: accent });
		text('HOW TO PAY', M + 12, y - 16, { f: bold, size: 8, color: accent });
		lines.forEach((l, n) => text(l, M + 12, y - 31 - n * 13));
		y -= h;
	}

	return doc.save();
}
