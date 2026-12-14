<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import {
		DEFAULT_EMAIL_TEMPLATE,
		EMPTY_PROFILE,
		MAIL_WAYS,
		STATUS_LABEL,
		UNITS,
		clientDisplay,
		clientLabel,
		emailSubject,
		fillTemplate,
		formatMoney,
		greetingName,
		invoiceTitle,
		invoiceTotals,
		isMailWay,
		lineCents,
		longDate,
		mailLink,
		overdueDays,
		owingCents,
		payidLine,
		parseMoney,
		parseQuantity,
		quantityLabel,
		type MailWay,
		type Service
	} from '#lib/invoices.ts';
	import { setAsideLine } from '#lib/tax-set-aside.ts';
	import { addDays } from '#lib/recurrence.ts';
	import { hoursOf } from '#lib/work.ts';
	import type { PageProps } from './$types';
	import { keepForm, saveForm, addForm } from '#lib/forms.ts';
	import { remember, remembered } from '#lib/device.ts';

	let { data, form }: PageProps = $props();

	const inv = $derived(data.invoice);
	const draft = $derived(inv?.status === 'draft');

	// ---- editing a draft ----
	type Row = { description: string; quantity: string; rate: string; day: string; unit: string; block_id: string };
	const blank = (): Row => ({ description: '', quantity: '1', rate: '', day: '', unit: '', block_id: '' });
	const toRows = (): Row[] =>
		data.lines.length
			? data.lines.map((l) => ({
					description: l.description,
					quantity: String(l.quantity),
					rate: (l.unit_cents / 100).toFixed(2),
					day: l.day ?? '',
					unit: l.unit ?? '',
					block_id: l.block_id ?? ''
				}))
			: [blank()];
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(toRows());
	// svelte-ignore state_referenced_locally
	let gst = $state(data.invoice?.gst ?? false);
	let dirty = $state(false);
	$effect(() => {
		// After a save (or someone else's change) the page data reloads: start from it again.
		void data.lines;
		rows = toRows();
		gst = data.invoice?.gst ?? false;
		dirty = false;
	});

	const parsed = $derived(rows.map((r) => ({ quantity: parseQuantity(r.quantity) ?? 0, unit_cents: parseMoney(r.rate) ?? 0 })));
	const totals = $derived(draft ? invoiceTotals(parsed, gst) : invoiceTotals(data.lines, inv?.gst ?? false));
	const owing = $derived(owingCents(totals.total, data.payments));
	// Batch L-2: the set-aside reminder (Business details). Never moves money.
	// Batch R-1: what to put aside for each payment (ATO estimate, your flat %, super), worked out on the server.
	const asideFor = (key: string) => data.setAside?.rows.find((r) => r.key === key) ?? null;
	const asideText = (key: string) => {
		const r = asideFor(key);
		return r && data.setAside ? setAsideLine(r, data.setAside, formatMoney) : '';
	};
	const restAside = $derived(data.setAside?.rows.find((r) => r.key.startsWith('rest:')) ?? null);
	// A recorded payment empties its boxes, so a second tap can't record it twice.
	const paymentForm: SubmitFunction = (input) => {
		const done = saveForm(input);
		return async (o) => {
			if (typeof done === 'function') await done(o);
			if (o.result.type !== 'success') return;
			for (const n of ['amount', 'note']) {
				const el = input.formElement.elements.namedItem(n);
				if (el instanceof HTMLInputElement) el.value = '';
			}
		};
	};

	/** A saved service becomes a new line (replacing an empty first line). */
	function addService(s: Service) {
		const row = { ...blank(), description: s.name, rate: (s.unit_cents / 100).toFixed(2), unit: s.unit };
		if (rows.length === 1 && !rows[0].description.trim() && !rows[0].rate.trim()) rows[0] = row;
		else rows.push(row);
		dirty = true;
	}

	// ---- bill my shifts ----
	// svelte-ignore state_referenced_locally
	let shiftFrom = $state(data.shifts?.from ?? addDays(data.today, -13));
	// svelte-ignore state_referenced_locally
	let shiftTo = $state(data.shifts?.to ?? data.today);

	// ---- the email draft ----
	const client = $derived(data.clients.find((c) => c.id === inv?.client_id));
	const who = $derived(inv?.snapshot?.client ?? client);
	const business = $derived(inv?.snapshot?.business?.name ?? data.profile?.name ?? '');
	const template = $derived(data.profile?.email_template ?? DEFAULT_EMAIL_TEMPLATE);
	let to = $state('');
	let subject = $state('');
	let body = $state('');
	$effect(() => {
		if (!inv) return;
		to = inv.snapshot?.client?.email ?? client?.email ?? '';
		subject = emailSubject(inv.number, business);
		body = fillTemplate(template, {
			client: greetingName(who),
			number: inv.number,
			total: formatMoney(totals.total),
			due: longDate(inv.due_date),
			business
		});
	});

	// Which way you opened mail last time goes first (kept on this device only).
	let lastWay = $state<MailWay>('gmail');
	$effect(() => {
		const saved = remembered('ats-mail-way');
		if (isMailWay(saved)) lastWay = saved;
	});
	const ways = $derived([...MAIL_WAYS].sort((a, b) => (a.value === lastWay ? -1 : b.value === lastWay ? 1 : 0)));
	let opened = $state(false);
	// No waiting here: the mail opens straight from the tap (phones block it after a wait).
	function opening(way: MailWay) {
		lastWay = way;
		remember('ats-mail-way', way);
		opened = true;
	}

	// ---- the PDF file (batch N-4, ADD-LATER 86) ----
	// Made on this device from the SAVED invoice. The app never sends it: on a phone your
	// own share sheet opens (pick Gmail and the PDF is attached); on a PC it's saved to
	// Downloads and your email draft opens beside it.
	let pdfBusy = $state(false);
	let pdfNote = $state('');
	async function makePdf(): Promise<File | null> {
		if (!inv) return null;
		const { invoicePdf, pdfFileName } = await import('#lib/invoice-pdf.ts');
		const current = data.profile ?? EMPTY_PROFILE;
		const biz = { ...current, ...(inv.snapshot?.business ?? {}) };
		const bytes = await invoicePdf({
			invoice: inv,
			lines: data.lines,
			business: biz,
			client: { name: '', ...(inv.snapshot?.client ?? client ?? {}) },
			logo: current.logo,
			accent: current.accent
		});
		return new File([bytes as BlobPart], pdfFileName(inv.number, biz.name ?? ''), { type: 'application/pdf' });
	}
	function saveFile(file: File) {
		const url = URL.createObjectURL(file);
		const a = document.createElement('a');
		a.href = url;
		a.download = file.name;
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}
	/** Can this device hand a PDF to another app (phones and tablets can; most PCs can't)? */
	function canShareFiles(): boolean {
		try {
			return !!navigator.canShare?.({ files: [new File([''], 'invoice.pdf', { type: 'application/pdf' })] });
		} catch {
			return false;
		}
	}
	async function downloadPdf() {
		if (pdfBusy || dirty) return;
		pdfBusy = true;
		pdfNote = '';
		try {
			const file = await makePdf();
			if (!file) return;
			saveFile(file);
			pdfNote = `Saved “${file.name}” to your downloads.`;
		} catch {
			pdfNote = 'Couldn’t make the PDF here. “Save as PDF / print” still works.';
		} finally {
			pdfBusy = false;
		}
	}
	async function sharePdf() {
		if (pdfBusy || dirty) return;
		pdfBusy = true;
		pdfNote = '';
		const share = canShareFiles();
		// On a PC the draft has to open straight from the click (browsers block it after a wait).
		if (!share) {
			window.open(mailLink(lastWay, to, subject, body), '_blank', 'noopener,noreferrer');
			opened = true;
		}
		try {
			const file = await makePdf();
			if (!file) return;
			if (share) {
				await navigator.share({ files: [file], title: subject, text: body });
				opened = true;
				pdfNote = 'Shared. Check the address in your email, then press Send there.';
			} else {
				saveFile(file);
				pdfNote = `Saved “${file.name}” to your downloads and opened your email draft. Drag the PDF into the draft, then press Send there.`;
			}
		} catch (e) {
			// Closing the share sheet without picking anything isn't a problem.
			pdfNote = e instanceof DOMException && e.name === 'AbortError' ? '' : 'Couldn’t make the PDF here. “Save as PDF / print” still works.';
		} finally {
			pdfBusy = false;
		}
	}

	let copied = $state('');
	async function copy(what: string, value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = what;
		} catch {
			copied = 'failed';
		}
		setTimeout(() => (copied = ''), 2000);
	}
	const confirmIt = (msg: string) => (e: MouseEvent) => {
		if (!confirm(msg)) e.preventDefault();
	};
	const late = $derived(inv ? overdueDays(inv, data.today) : 0);
	const billTo = $derived(clientDisplay(who));
</script>

<main>
	<p class="back"><a href="/invoices">‹ All invoices</a></p>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	{#if inv}
		<h1>
			{invoiceTitle(draft ? gst : inv.gst)} {inv.number}
			{#if late}<span class="status late">Overdue · {late} day{late === 1 ? '' : 's'}</span>{:else}<span class="status s-{inv.status}">{STATUS_LABEL[inv.status]}</span>{/if}
		</h1>

		{#if data.profile && !data.profile.abn.trim() && inv.status !== 'cancelled'}
			<p class="note">Your ABN is blank. A business you bill may have to hold back tax from your payment without it. Add it under <a href="/invoices">Your business details</a>.</p>
		{/if}

		{#if draft}
			<form method="POST" action="?/save" use:enhance={saveForm} oninput={() => (dirty = true)} class="edit">
				<div class="grid">
					<label class="wide">
						<span class="label">Client</span>
						<select name="client_id">
							{#each data.clients as c (c.id)}<option value={c.id} selected={c.id === inv.client_id}>{clientLabel(c)}</option>{/each}
						</select>
					</label>
					<label><span class="label">Invoice date</span><input type="date" name="issue_date" value={inv.issue_date} required /></label>
					<label><span class="label">Due date</span><input type="date" name="due_date" value={inv.due_date} required /></label>
				</div>

				{#if data.services.length}
					<div class="services" role="group" aria-label="Add a saved service">
						<span class="label">Add a saved service</span>
						{#each data.services as s (s.id)}
							<button type="button" class="quiet chip" onclick={() => addService(s)}>+ {s.name} <span class="small">{formatMoney(s.unit_cents)}{s.unit ? `/${s.unit}` : ''}</span></button>
						{/each}
					</div>
				{/if}

				<div class="lines" role="group" aria-label="Lines">
					<div class="line head" aria-hidden="true"><span>Description</span><span>Date</span><span>Qty</span><span>Unit</span><span>Rate ($)</span><span>Amount</span><span></span></div>
					{#each rows as r, i (i)}
						<div class="line">
							<input name="description" bind:value={r.description} maxlength="300" placeholder="e.g. Support work" aria-label="Line {i + 1} description" />
							<input name="day" type="date" bind:value={r.day} aria-label="Line {i + 1} date (optional)" />
							<input name="quantity" bind:value={r.quantity} inputmode="decimal" aria-label="Line {i + 1} quantity or hours" />
							<select name="unit" bind:value={r.unit} aria-label="Line {i + 1} unit">
								{#each UNITS as u (u)}<option value={u}>{u || '—'}</option>{/each}
							</select>
							<input name="rate" bind:value={r.rate} inputmode="decimal" placeholder="0.00" aria-label="Line {i + 1} rate in dollars" />
							<span class="amt">{formatMoney(lineCents(parsed[i].quantity, parsed[i].unit_cents))}</span>
							<input type="hidden" name="block_id" value={r.block_id} />
							<button type="button" class="x" aria-label="Remove line {i + 1}" onclick={() => { rows.splice(i, 1); if (!rows.length) rows.push(blank()); dirty = true; }}>✕</button>
						</div>
					{/each}
					<button type="button" class="quiet add-line" onclick={() => { rows.push(blank()); dirty = true; }}>+ Add a line</button>
				</div>

				<label class="check"><input type="checkbox" name="gst" bind:checked={gst} /> Add GST (10%)</label>
				<label><span class="label">Notes (optional, printed on the invoice)</span><textarea name="notes" rows="2" maxlength="1000">{inv.notes}</textarea></label>

				<dl class="totals">
					{#if gst}<dt>Subtotal</dt><dd>{formatMoney(totals.subtotal)}</dd><dt>GST</dt><dd>{formatMoney(totals.gst)}</dd>{/if}
					<dt class="big">Total{gst ? ' incl. GST' : ''}</dt><dd class="big">{formatMoney(totals.total)}</dd>
				</dl>
				<div class="actions">
					<button class="primary">Save{dirty ? ' changes' : ''}</button>
				</div>
			</form>

			<details class="do shifts" open={!!data.shifts}>
				<summary>Bill my shifts</summary>
				<p class="small">Turns your work blocks into lines: the date, the hours, and the rate of a saved service. A shift can only be on one invoice (a cancelled invoice frees it again).</p>
				{#if dirty}<p class="warn">Save your changes first.</p>{/if}
				<form method="GET" class="row">
					<label><span class="label">From</span><input type="date" name="from" bind:value={shiftFrom} required /></label>
					<label><span class="label">To</span><input type="date" name="to" bind:value={shiftTo} required /></label>
					<button class="quiet" disabled={dirty}>Find shifts</button>
				</form>
				{#if data.shifts}
					{#if data.shifts.blocks === null}
						<p class="warn">Couldn't load your shifts. Nothing is lost: try again in a moment.</p>
					{:else if !data.shifts.blocks.length}
						<p class="small">No unbilled work blocks from {longDate(data.shifts.from)} to {longDate(data.shifts.to)} (future days aren't included).</p>
					{:else if !data.services.length}
						<p class="small">Add a saved service (like "Support work, $45 per hour") on the <a href="/invoices">Invoices tab</a> first, for the rate.</p>
					{:else}
						<form method="POST" action="?/billShifts" use:enhance={keepForm}>
							<ul class="picks">
								{#each data.shifts.blocks as b (b.id)}
									<li>
										<label class="check">
											<input type="checkbox" name="block" value={b.id} checked={b.done} />
											<span>{longDate(b.day)} · {b.title} <span class="small">· {hoursOf(b.minutes)} h{b.kind !== 'shift' ? ` · ${b.kind}` : ''}{b.done ? '' : ' · not ticked done'}</span></span>
										</label>
									</li>
								{/each}
							</ul>
							<div class="row">
								<label class="grow">
									<span class="label">Bill them as</span>
									<select name="service_id">{#each data.services as s (s.id)}<option value={s.id}>{s.name} ({formatMoney(s.unit_cents)}{s.unit ? `/${s.unit}` : ''})</option>{/each}</select>
								</label>
								<button class="primary" disabled={dirty}>Add to this invoice</button>
							</div>
						</form>
					{/if}
				{/if}
			</details>
		{:else}
			<p class="small">
				To {billTo.main}{billTo.attn ? ` (Attn: ${billTo.attn})` : ''} · dated {longDate(inv.issue_date)} · due {longDate(inv.due_date)}{inv.paid_on ? ` · paid ${longDate(inv.paid_on)}` : ''}
			</p>
			<ul class="view">
				{#each data.lines as l (l.id)}
					<li>
						<span>{l.description} <span class="small">· {l.day ? `${longDate(l.day)} · ` : ''}{quantityLabel(l.quantity, l.unit)} × {formatMoney(l.unit_cents)}</span></span>
						<span class="amt">{formatMoney(lineCents(l.quantity, l.unit_cents))}</span>
					</li>
				{/each}
			</ul>
			<dl class="totals">
				{#if inv.gst}<dt>Subtotal</dt><dd>{formatMoney(totals.subtotal)}</dd><dt>GST</dt><dd>{formatMoney(totals.gst)}</dd>{/if}
				<dt class="big">Total{inv.gst ? ' incl. GST' : ''}</dt><dd class="big">{formatMoney(totals.total)}</dd>
				{#if data.payments.length}<dt>Paid so far</dt><dd>{formatMoney(totals.total - owing)}</dd><dt class="big">Still owing</dt><dd class="big">{formatMoney(owing)}</dd>{/if}
			</dl>
			{#if inv.notes}<p class="small">{inv.notes}</p>{/if}
			<p class="small">Sent invoices can't be changed, so your records stay honest. If something's wrong, mark it cancelled and start a new one (Bill again copies it).</p>
		{/if}

			{#if inv.status === 'sent' || inv.status === 'paid'}
				<!-- Batch L-1: part-payments (a record only: the app never moves money). -->
				<Fold key="invoice-payments" title="Payments" class="do" keep>
					{#if data.payments.length}
						<ul class="view">
							{#each data.payments as p (p.id)}
								<li>
									<span>{longDate(p.paid_on)}{p.note ? ` · ${p.note}` : ''}{#if asideText(p.id)}<br /><span class="small aside">{asideText(p.id)}</span>{/if}</span>
									<span class="amt">{formatMoney(p.amount_cents)}
										<form method="POST" action="?/removePayment" use:enhance={keepForm} class="inline">
											<input type="hidden" name="payment" value={p.id} />
											<button class="quiet" aria-label="Remove payment of {formatMoney(p.amount_cents)}" onclick={confirmIt(`Remove the ${formatMoney(p.amount_cents)} payment from ${longDate(p.paid_on)}?`)}>×</button>
										</form>
									</span>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="small">Paid in parts? Record each amount as it arrives. When they add up to the total, it’s marked paid.</p>
					{/if}
					{#if restAside && data.setAside}
						<p class="small aside">{data.payments.length ? 'The rest' : 'Paid'} {longDate(restAside.paid_on)}, {formatMoney(restAside.cents)}: {setAsideLine(restAside, data.setAside, formatMoney)}</p>
					{/if}
					{#if data.setAside?.rows.length}
						<p class="small">Estimates, not tax advice. Tax rates: ATO ({data.setAside.source.date}). You move the money yourself: the app never does. The full sum is in <a href="/money?tab=income">Money → Income & tax</a>.</p>
					{/if}
					{#if inv.status === 'sent'}
						<form method="POST" action="?/addPayment" use:enhance={paymentForm} class="paid wrap">
							<label><span class="label">Amount</span><input name="amount" inputmode="decimal" placeholder={(owing / 100).toFixed(2)} required /></label>
							<label><span class="label">Arrived on</span><input type="date" name="paid_on" value={data.today} max={data.today} required /></label>
							<label><span class="label">Note (optional)</span><input name="note" maxlength="120" /></label>
							<button class="primary">Add payment</button>
						</form>
					{/if}
				</Fold>
			{/if}

		<Fold key="invoice-export" title="Export and status" class="do" keep>
			{#if dirty}<p class="warn">Save your changes first.</p>{/if}
			<div class="actions wrap">
				<a class="button quiet" class:disabled={dirty} href="/invoices/{inv.id}/print">Save as PDF / print</a>
				<button type="button" class="quiet" disabled={dirty || pdfBusy} onclick={downloadPdf}>Download PDF</button>
				{#if inv.status === 'draft'}
					<form method="POST" action="?/status" use:enhance={addForm} class="inline">
						<button class="quiet" name="status" value="sent" disabled={dirty} onclick={confirmIt('Mark as sent? After that it can no longer be changed.')}>Mark as sent</button>
					</form>
					<form method="POST" action="?/delete" class="inline">
						<button class="quiet danger" onclick={confirmIt(`Delete draft ${inv.number}? This cannot be undone.`)}>Delete draft</button>
					</form>
				{:else if inv.status === 'sent'}
					<form method="POST" action="?/status" use:enhance={addForm} class="paid">
						<label><span class="label">Money arrived on</span><input type="date" name="paid_on" value={data.today} max={data.today} required /></label>
						<button class="primary" name="status" value="paid">Mark as paid</button>
					</form>
					<form method="POST" action="?/status" use:enhance={addForm} class="inline">
						<button class="quiet" name="status" value="cancelled" onclick={confirmIt('Mark this invoice as cancelled? This cannot be undone.')}>Cancel invoice</button>
					</form>
				{:else if inv.status === 'paid'}
					<form method="POST" action="?/status" use:enhance={addForm} class="inline">
						<button class="quiet" name="status" value="sent">Not paid after all</button>
					</form>
				{/if}
				<form method="POST" action="?/billAgain" class="inline">
					<button class="quiet" disabled={dirty} onclick={confirmIt(`Start a new draft copied from ${inv.number}? It gets the next number and today's date.`)}>Bill again</button>
				</form>
			</div>
		</Fold>

		{#if inv.status !== 'cancelled'}
			<Fold key="invoice-email" title="Email it" class="do" keep>
				<p class="small">“Share invoice” makes the PDF on this device. On a phone, pick Gmail (or any app) and the PDF is attached. On a PC, the PDF is saved to your downloads and your draft opens: drag it in. You press Send; the app never sends anything by itself.</p>
				<label><span class="label">To</span><input type="email" bind:value={to} /></label>
				<label><span class="label">Subject</span><input bind:value={subject} /></label>
				<label><span class="label">Message</span><textarea rows="7" bind:value={body}></textarea></label>
				{#if dirty}<p class="warn">Save your changes first.</p>{/if}
				<div class="actions wrap">
					<button type="button" class="primary" disabled={dirty || pdfBusy} onclick={sharePdf}>{pdfBusy ? 'Making the PDF…' : 'Share invoice (PDF)'}</button>
				</div>
				{#if pdfNote}<p class="small" role="status">{pdfNote}</p>{/if}
				<p class="small">Or open the email without the PDF:</p>
				<div class="actions wrap">
					{#each ways as w (w.value)}
						<a
							class="button quiet"
							class:disabled={dirty}
							href={mailLink(w.value, to, subject, body)}
							target={w.value === 'app' ? undefined : '_blank'}
							rel="noopener noreferrer"
							onclick={() => opening(w.value)}>{w.label}</a
						>
					{/each}
				</div>
				<div class="actions wrap copies">
					<span class="small">Or copy and paste:</span>
					<button type="button" class="quiet" onclick={() => copy('address', to)}>{copied === 'address' ? 'Copied ✓' : 'Copy address'}</button>
					<button type="button" class="quiet" onclick={() => copy('subject', subject)}>{copied === 'subject' ? 'Copied ✓' : 'Copy subject'}</button>
					<button type="button" class="quiet" onclick={() => copy('message', body)}>{copied === 'message' ? 'Copied ✓' : 'Copy message'}</button>
					{#if copied === 'failed'}<span class="warn">Couldn't copy here. Select the text and copy it yourself.</span>{/if}
				</div>
				{#if opened}
					<p class="small">Nothing opened? Gmail and Outlook open in a new tab; "mail app" needs a mail program on this device. The copy buttons always work.</p>
					{#if draft}
						<form method="POST" action="?/status" use:enhance={addForm} class="sentq">
							<span>Sent it? Mark this invoice as sent (it then can't be changed).</span>
							<button class="primary" name="status" value="sent">Mark as sent</button>
						</form>
					{/if}
				{/if}
				<details class="tpl">
					<summary>Change my usual message</summary>
					<form method="POST" action="?/template" use:enhance={saveForm}>
						<p class="small">Use {'{client}'} (their first name), {'{number}'}, {'{total}'}, {'{due}'} and {'{business}'}; they're filled in for each invoice.</p>
						<textarea name="email_template" rows="7" maxlength="2000">{template}</textarea>
						<button class="quiet">Save as my usual message</button>
					</form>
				</details>
			</Fold>
		{/if}
	{/if}
</main>

<style>
	main { max-width: 56rem; margin: 0 auto; padding: 0 1.5rem; }
	.back a { color: var(--muted); text-decoration: none; font-size: 0.9rem; }
	h1 { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
	main :global(.fold.do > .head h2) { font-size: 1rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; margin: 0 0 0.5rem; border-bottom: 2px solid var(--line); padding-bottom: 0.25rem; }
	.status { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); border: 1px solid var(--line); padding: 0.15rem 0.45rem; border-radius: var(--radius); }
	.s-sent { color: var(--hot-text); }
	.s-paid { color: var(--rank-lo); }
	.late { color: var(--danger); }
	.note { background: var(--panel); border-left: 3px solid var(--hot-text); padding: 0.6rem 0.8rem; border-radius: var(--radius); font-size: 0.9rem; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 0.2rem; }
	label { display: block; margin-bottom: 0.6rem; }
	select, input:not([type='checkbox']), textarea {
		width: 100%; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius);
	}
	textarea { resize: vertical; }
	.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.7rem; }
	.wide { grid-column: 1 / -1; }
	.row { display: flex; gap: 0.6rem; align-items: end; flex-wrap: wrap; }
	.row label { margin-bottom: 0; }
	.grow { flex: 1 1 12rem; }
	.services { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.3rem 0 0.6rem; }
	.services .label { width: 100%; margin: 0; }
	.chip { min-height: 2.25rem; padding: 0.3rem 0.7rem; }
	.lines { margin: 0.5rem 0 0.8rem; }
	.line { display: grid; grid-template-columns: 1fr 9rem 4.5rem 5.5rem 6rem 6rem 2.5rem; gap: 0.4rem; align-items: center; margin-bottom: 0.4rem; }
	.line.head { font-size: 0.75rem; color: var(--muted); margin-bottom: 0.2rem; }
	.amt { text-align: right; font-variant-numeric: tabular-nums; }
	.x { background: none; border: none; color: var(--muted); cursor: pointer; min-height: 2.5rem; font: inherit; }
	@media (max-width: 760px) {
		.line { grid-template-columns: 1fr 1fr 1fr 2.5rem; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
		.line > input[name='description'] { grid-column: 1 / -1; }
		.line > input[name='day'] { grid-column: 1 / 3; }
		.line .amt { grid-column: 1 / 4; }
		.line .x { grid-row: 2; grid-column: 4; }
		.line.head { display: none; }
	}
	.check { display: flex; gap: 0.5rem; align-items: center; }
	.check input { width: 1.2rem; height: 1.2rem; flex: none; }
	.totals { display: grid; grid-template-columns: 1fr auto; gap: 0.25rem 1rem; max-width: 20rem; margin: 0.8rem 0 0.8rem auto; }
	.totals dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
	.totals .big { font-weight: 700; font-size: 1.1rem; }
	.view { list-style: none; padding: 0; }
	.view li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.45rem 0; border-bottom: 1px solid var(--line); }
	main :global(.fold.do) { margin-top: 1.5rem; }
	.shifts summary { cursor: pointer; font-weight: 600; }
	.picks { list-style: none; padding: 0; margin: 0.6rem 0; }
	.picks li { border-bottom: 1px solid var(--line); padding: 0.2rem 0; }
	.picks label { margin: 0.3rem 0; }
	.actions { display: flex; gap: 0.6rem; align-items: end; }
	.wrap { flex-wrap: wrap; }
	.inline { display: contents; }
	.paid { display: flex; gap: 0.6rem; align-items: end; }
	.paid label { margin: 0; }
	.paid.wrap { flex-wrap: wrap; }
	.amt .inline { display: inline; margin-left: 0.4rem; }
	.copies { margin-top: 0.6rem; align-items: center; }
	.sentq { display: flex; gap: 0.8rem; align-items: center; flex-wrap: wrap; margin-top: 0.6rem; padding: 0.6rem 0.8rem; background: var(--panel); border-radius: var(--radius); }
	button, .button {
		font: inherit; cursor: pointer; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; box-sizing: border-box;
		display: inline-flex; align-items: center; gap: 0.35rem; text-decoration: none;
	}
	.primary { border: none; background: var(--accent); color: var(--on-accent); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.danger { color: var(--danger); }
	.add-line { margin-top: 0.2rem; }
	.disabled, button:disabled { opacity: 0.45; pointer-events: none; }
	.warn { color: var(--danger); font-size: 0.85rem; margin: 0 0 0.5rem; }
	.tpl { margin-top: 1rem; }
	.tpl summary { cursor: pointer; color: var(--muted); }
	.tpl form { display: grid; gap: 0.5rem; margin-top: 0.5rem; }
	.tpl button { justify-self: start; }
</style>
