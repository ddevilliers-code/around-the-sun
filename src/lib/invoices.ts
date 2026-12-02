// Invoicing (batch F-0, Dave, 2 Dec 2026): the plain logic, shared by the screens and
// the server, kept here so it's easy to test. Money is always whole cents.
// The GST setting is a template choice ("Tax invoice" + 10% GST), not tax advice.

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';

export interface BusinessProfile {
	name: string;
	abn: string;
	address: string;
	email: string;
	phone: string;
	pay_details: string;
	logo: string | null;
	accent: string;
	gst_registered: boolean;
	prefix: string;
	next_number: number;
	terms_days: number;
	email_template: string | null;
}

export const EMPTY_PROFILE: BusinessProfile = {
	name: '',
	abn: '',
	address: '',
	email: '',
	phone: '',
	pay_details: '',
	logo: null,
	accent: '#1e6fd9',
	gst_registered: false,
	prefix: 'INV-',
	next_number: 1,
	terms_days: 14,
	email_template: null
};

export interface Client {
	id: string;
	name: string;
	email: string;
	address: string;
	abn: string;
}

export interface LineInput {
	description: string;
	quantity: number;
	unit_cents: number;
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
export function invoiceTotals(lines: { quantity: number | string; unit_cents: number | string }[], gst: boolean) {
	const subtotal = lines.reduce((a, l) => a + lineCents(Number(l.quantity), Number(l.unit_cents)), 0);
	const tax = gst ? Math.round(subtotal / 10) : 0;
	return { subtotal, gst: tax, total: subtotal + tax };
}

// ---- dates and numbers ----------------------------------------------------------

export function addDaysIso(isoDate: string, days: number): string {
	return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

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
