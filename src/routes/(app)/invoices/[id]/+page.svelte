<script lang="ts">
	import { enhance, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import {
		DEFAULT_EMAIL_TEMPLATE,
		STATUS_LABEL,
		emailSubject,
		fillTemplate,
		formatMoney,
		invoiceTitle,
		invoiceTotals,
		lineCents,
		longDate,
		mailtoLink,
		parseMoney,
		parseQuantity
	} from '#lib/invoices.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const inv = $derived(data.invoice);
	const draft = $derived(inv?.status === 'draft');

	// ---- editing a draft ----
	type Row = { description: string; quantity: string; rate: string };
	const toRows = (): Row[] =>
		data.lines.length
			? data.lines.map((l) => ({ description: l.description, quantity: String(l.quantity), rate: (l.unit_cents / 100).toFixed(2) }))
			: [{ description: '', quantity: '1', rate: '' }];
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

	// ---- the email draft ----
	const client = $derived(data.clients.find((c) => c.id === inv?.client_id));
	const clientName = $derived(inv?.snapshot?.client?.name ?? client?.name ?? '');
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
			client: clientName,
			number: inv.number,
			total: formatMoney(totals.total),
			due: longDate(inv.due_date),
			business
		});
	});
	let markSent = $state(true);
	let copied = $state(false);

	async function openMail(e: MouseEvent) {
		e.preventDefault();
		const link = mailtoLink(to, subject, body);
		if (draft && markSent) {
			const fd = new FormData();
			fd.set('status', 'sent');
			const res = await fetch('?/status', { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
			const result = deserialize(await res.text());
			if (result.type === 'failure') {
				alert(String((result.data as { message?: string })?.message ?? 'Could not mark it as sent.'));
				return;
			}
			await invalidateAll();
		}
		location.href = link;
	}
	async function copy() {
		await navigator.clipboard.writeText(`${subject}\n\n${body}`);
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}
	const confirmIt = (msg: string) => (e: MouseEvent) => {
		if (!confirm(msg)) e.preventDefault();
	};
</script>

<main>
	<p class="back"><a href="/invoices">‹ All invoices</a></p>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	{#if inv}
		<h1>{invoiceTitle(draft ? gst : inv.gst)} {inv.number} <span class="status s-{inv.status}">{STATUS_LABEL[inv.status]}</span></h1>

		{#if draft}
			<form method="POST" action="?/save" use:enhance={() => async ({ update }) => update({ reset: false })} oninput={() => (dirty = true)} class="edit">
				<div class="grid">
					<label class="wide">
						<span class="label">Client</span>
						<select name="client_id">
							{#each data.clients as c (c.id)}<option value={c.id} selected={c.id === inv.client_id}>{c.name}</option>{/each}
						</select>
					</label>
					<label><span class="label">Invoice date</span><input type="date" name="issue_date" value={inv.issue_date} required /></label>
					<label><span class="label">Due date</span><input type="date" name="due_date" value={inv.due_date} required /></label>
				</div>

				<div class="lines" role="group" aria-label="Lines">
					<div class="line head" aria-hidden="true"><span>Description</span><span>Qty / hours</span><span>Rate ($)</span><span>Amount</span><span></span></div>
					{#each rows as r, i (i)}
						<div class="line">
							<input name="description" bind:value={r.description} maxlength="300" placeholder="e.g. Support work 2 Dec" aria-label="Line {i + 1} description" />
							<input name="quantity" bind:value={r.quantity} inputmode="decimal" aria-label="Line {i + 1} quantity or hours" />
							<input name="rate" bind:value={r.rate} inputmode="decimal" placeholder="0.00" aria-label="Line {i + 1} rate in dollars" />
							<span class="amt">{formatMoney(lineCents(parsed[i].quantity, parsed[i].unit_cents))}</span>
							<button type="button" class="x" aria-label="Remove line {i + 1}" onclick={() => { rows.splice(i, 1); if (!rows.length) rows.push({ description: '', quantity: '1', rate: '' }); dirty = true; }}>✕</button>
						</div>
					{/each}
					<button type="button" class="quiet add-line" onclick={() => { rows.push({ description: '', quantity: '1', rate: '' }); dirty = true; }}>+ Add a line</button>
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
		{:else}
			<p class="small">To {clientName} · dated {longDate(inv.issue_date)} · due {longDate(inv.due_date)}</p>
			<ul class="view">
				{#each data.lines as l (l.id)}
					<li><span>{l.description} <span class="small">· {l.quantity} × {formatMoney(l.unit_cents)}</span></span><span class="amt">{formatMoney(lineCents(l.quantity, l.unit_cents))}</span></li>
				{/each}
			</ul>
			<dl class="totals">
				{#if inv.gst}<dt>Subtotal</dt><dd>{formatMoney(totals.subtotal)}</dd><dt>GST</dt><dd>{formatMoney(totals.gst)}</dd>{/if}
				<dt class="big">Total{inv.gst ? ' incl. GST' : ''}</dt><dd class="big">{formatMoney(totals.total)}</dd>
			</dl>
			{#if inv.notes}<p class="small">{inv.notes}</p>{/if}
			<p class="small">Sent invoices can't be changed, so your records stay honest. If something's wrong, mark it cancelled and start a new one.</p>
		{/if}

		<section class="do">
			<h2>Export and status</h2>
			{#if dirty}<p class="warn">Save your changes first.</p>{/if}
			<div class="actions wrap">
				<a class="button quiet" class:disabled={dirty} href="/invoices/{inv.id}/print">Save as PDF / print</a>
				<form method="POST" action="?/status" use:enhance class="inline">
					{#if inv.status === 'draft'}
						<button class="quiet" name="status" value="sent" disabled={dirty} onclick={confirmIt('Mark as sent? After that it can no longer be changed.')}>Mark as sent</button>
					{:else if inv.status === 'sent'}
						<button class="primary" name="status" value="paid">Mark as paid</button>
						<button class="quiet" name="status" value="cancelled" onclick={confirmIt('Mark this invoice as cancelled? This cannot be undone.')}>Cancel invoice</button>
					{:else if inv.status === 'paid'}
						<button class="quiet" name="status" value="sent">Not paid after all</button>
					{/if}
				</form>
				{#if draft}
					<form method="POST" action="?/delete" class="inline">
						<button class="quiet danger" onclick={confirmIt(`Delete draft ${inv.number}? This cannot be undone.`)}>Delete draft</button>
					</form>
				{/if}
			</div>
		</section>

		{#if inv.status !== 'cancelled'}
			<section class="do">
				<h2>Email it</h2>
				<p class="small">Opens your own mail app with this ready to go. Attach the PDF there and press send. The app never sends anything by itself.</p>
				<label><span class="label">To</span><input type="email" bind:value={to} /></label>
				<label><span class="label">Subject</span><input bind:value={subject} /></label>
				<label><span class="label">Message</span><textarea rows="7" bind:value={body}></textarea></label>
				{#if draft}<label class="check"><input type="checkbox" bind:checked={markSent} /> Also mark it as sent (it then can't be changed)</label>{/if}
				<div class="actions wrap">
					<a class="button primary" class:disabled={dirty} href={mailtoLink(to, subject, body)} onclick={openMail}>Open in Mail</a>
					<button type="button" class="quiet" onclick={copy}>{copied ? 'Copied ✓' : 'Copy message'}</button>
				</div>
				<details class="tpl">
					<summary>Change my usual message</summary>
					<form method="POST" action="?/template" use:enhance={() => async ({ update }) => update({ reset: false })}>
						<p class="small">Use {'{client}'}, {'{number}'}, {'{total}'}, {'{due}'} and {'{business}'}; they're filled in for each invoice.</p>
						<textarea name="email_template" rows="7" maxlength="2000">{template}</textarea>
						<button class="quiet">Save as my usual message</button>
					</form>
				</details>
			</section>
		{/if}
	{/if}
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	.back a { color: var(--muted); text-decoration: none; font-size: 0.9rem; }
	h1 { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
	h2 { font-size: 1rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; margin: 0 0 0.5rem; border-bottom: 2px solid var(--line); padding-bottom: 0.25rem; }
	.status { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); border: 1px solid var(--line); padding: 0.15rem 0.45rem; border-radius: var(--radius); }
	.s-sent { color: var(--hot-text); }
	.s-paid { color: var(--rank-lo); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 0.2rem; }
	label { display: block; margin-bottom: 0.6rem; }
	select, input:not([type='checkbox']), textarea {
		width: 100%; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius);
	}
	textarea { resize: vertical; }
	.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.7rem; }
	.wide { grid-column: 1 / -1; }
	.lines { margin: 0.5rem 0 0.8rem; }
	.line { display: grid; grid-template-columns: 1fr 5.5rem 6.5rem 6.5rem 2.5rem; gap: 0.4rem; align-items: center; margin-bottom: 0.4rem; }
	.line.head { font-size: 0.75rem; color: var(--muted); margin-bottom: 0.2rem; }
	.amt { text-align: right; font-variant-numeric: tabular-nums; }
	.x { background: none; border: none; color: var(--muted); cursor: pointer; min-height: 2.5rem; font: inherit; }
	@media (max-width: 600px) {
		.line { grid-template-columns: 1fr 1fr 2.5rem; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
		.line > input:first-child { grid-column: 1 / -1; }
		.line .amt { grid-column: 1 / 3; }
		.line .x { grid-row: 2; grid-column: 3; }
		.line.head { display: none; }
	}
	.check { display: flex; gap: 0.5rem; align-items: center; }
	.check input { width: 1.2rem; height: 1.2rem; }
	.totals { display: grid; grid-template-columns: 1fr auto; gap: 0.25rem 1rem; max-width: 20rem; margin: 0.8rem 0 0.8rem auto; }
	.totals dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
	.totals .big { font-weight: 700; font-size: 1.1rem; }
	.view { list-style: none; padding: 0; }
	.view li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.45rem 0; border-bottom: 1px solid var(--line); }
	.do { margin-top: 1.5rem; }
	.actions { display: flex; gap: 0.6rem; }
	.wrap { flex-wrap: wrap; }
	.inline { display: contents; }
	button, .button {
		font: inherit; cursor: pointer; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; box-sizing: border-box;
		display: inline-flex; align-items: center; text-decoration: none;
	}
	.primary { border: none; background: var(--accent); color: var(--on-accent); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.danger { color: var(--danger); }
	.add-line { margin-top: 0.2rem; }
	.disabled { opacity: 0.45; pointer-events: none; }
	.warn { color: var(--danger); font-size: 0.85rem; margin: 0 0 0.5rem; }
	.tpl { margin-top: 1rem; }
	.tpl summary { cursor: pointer; color: var(--muted); }
	.tpl form { display: grid; gap: 0.5rem; margin-top: 0.5rem; }
	.tpl button { justify-self: start; }
</style>
