<script lang="ts">
	import { clientDisplay, formatAbn, formatMoney, invoiceTitle, invoiceTotals, lineCents, longDate, payidLine, quantityLabel } from '#lib/invoices.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i = $derived(data.invoice);
	const b = $derived(data.business);
	const t = $derived(invoiceTotals(data.lines, i.gst));
	const title = $derived(invoiceTitle(i.gst));
	const billTo = $derived(clientDisplay(data.client));
	const dated = $derived(data.lines.some((l) => l.day));
</script>

<svelte:head><title>{title} {i.number}{b.name ? ` · ${b.name}` : ''}</title></svelte:head>

<div class="bar">
	<a href="/invoices/{i.id}">‹ Back</a>
	<button type="button" onclick={() => window.print()}>Save as PDF / print</button>
	<span>In the print screen, choose “Save as PDF”. On iPhone: Share → Save to Files.</span>
</div>

<article class="page" style="--inv: {data.accent}">
	<header>
		<div>
			{#if data.logo}<img src={data.logo} alt="{b.name} logo" class="logo" />{/if}
			<div class="from">
				<strong>{b.name}</strong>
				{#if b.abn}<div>ABN {formatAbn(b.abn)}</div>{/if}
				{#if b.address}<div class="pre">{b.address}</div>{/if}
				{#if b.email}<div>{b.email}</div>{/if}
				{#if b.phone}<div>{b.phone}</div>{/if}
			</div>
		</div>
		<div class="title">
			<h1>{title}</h1>
			<dl>
				<dt>Number</dt><dd>{i.number}</dd>
				<dt>Date</dt><dd>{longDate(i.issue_date)}</dd>
				<dt>Due</dt><dd>{longDate(i.due_date)}</dd>
			</dl>
			{#if i.status === 'paid'}<p class="stamp">Paid</p>{:else if i.status === 'cancelled'}<p class="stamp void">Cancelled</p>{/if}
		</div>
	</header>

	<section class="to">
		<div class="lbl">Bill to</div>
		<strong>{billTo.main}</strong>
		{#if billTo.attn}<div>Attn: {billTo.attn}</div>{/if}
		{#if data.client.abn}<div>ABN {formatAbn(data.client.abn)}</div>{/if}
		{#if data.client.address}<div class="pre">{data.client.address}</div>{/if}
		{#if data.client.email}<div>{data.client.email}</div>{/if}
	</section>

	<table>
		<thead><tr>{#if dated}<th>Date</th>{/if}<th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead>
		<tbody>
			{#each data.lines as l (l.id)}
				<tr>{#if dated}<td class="d">{l.day ? longDate(l.day) : ''}</td>{/if}<td>{l.description}</td><td class="n">{quantityLabel(l.quantity, l.unit)}</td><td class="n">{formatMoney(l.unit_cents)}</td><td class="n">{formatMoney(lineCents(l.quantity, l.unit_cents))}</td></tr>
			{/each}
		</tbody>
	</table>

	<dl class="totals">
		{#if i.gst}<dt>Subtotal</dt><dd>{formatMoney(t.subtotal)}</dd><dt>GST (10%)</dt><dd>{formatMoney(t.gst)}</dd>{/if}
		<dt class="big">Total{i.gst ? ' (incl. GST)' : ''}</dt><dd class="big">{formatMoney(t.total)}</dd>
	</dl>

	{#if i.notes}<p class="pre notes">{i.notes}</p>{/if}
	{#if b.pay_details || payidLine(b.payid, i.number)}
		<section class="pay"><div class="lbl">How to pay</div>{#if b.pay_details}<div class="pre">{b.pay_details}</div>{/if}{#if payidLine(b.payid, i.number)}<div>{payidLine(b.payid, i.number)}</div>{/if}</section>
	{/if}
</article>

<style>
	/* Always white paper, whatever the app's look. */
	:global(html), :global(body) { background: var(--paper-desk) !important; color: var(--paper-text) !important; }
	.bar { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; max-width: 52rem; margin: 0 auto; padding: 0.8rem 1rem; font-size: 0.85rem; color: var(--paper-muted); }
	.bar a { color: var(--paper-link); }
	.bar button { font: inherit; padding: 0.5rem 1rem; min-height: 2.5rem; border: none; border-radius: 4px; background: var(--paper-link); color: var(--paper); cursor: pointer; }
	.page {
		box-sizing: border-box; max-width: 52rem; margin: 0 auto 2rem; padding: 2.5rem; background: var(--paper); color: var(--paper-text);
		font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-size: 0.92rem; line-height: 1.45;
		box-shadow: 0 1px 6px rgba(0, 0, 0, 0.12);
	}
	header { display: flex; justify-content: space-between; gap: 2rem; padding-bottom: 1.2rem; border-bottom: 3px solid var(--inv); }
	.logo { max-width: 12rem; max-height: 5rem; display: block; margin-bottom: 0.8rem; }
	.title { text-align: right; }
	h1 { font-family: inherit; margin: 0 0 0.5rem; color: var(--inv); font-size: 1.8rem; text-transform: uppercase; letter-spacing: 0.04em; }
	.title dl { display: grid; grid-template-columns: auto auto; gap: 0.1rem 0.8rem; justify-content: end; margin: 0; }
	dt { color: var(--paper-muted); }
	dd { margin: 0; }
	.stamp { display: inline-block; margin: 0.6rem 0 0; padding: 0.2rem 0.7rem; border: 2px solid var(--paper-paid); color: var(--paper-paid); font-weight: 700; text-transform: uppercase; }
	.stamp.void { border-color: var(--paper-void); color: var(--paper-void); }
	.to { margin: 1.4rem 0; }
	.lbl { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--inv); font-weight: 700; margin-bottom: 0.2rem; }
	.pre { white-space: pre-line; }
	table { width: 100%; border-collapse: collapse; }
	th { text-align: left; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--paper); background: var(--inv); padding: 0.45rem 0.6rem; }
	td { padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--paper-line); vertical-align: top; }
	.d { white-space: nowrap; }
	.n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.totals { display: grid; grid-template-columns: auto auto; gap: 0.25rem 1.5rem; justify-content: end; margin: 1rem 0 0; font-variant-numeric: tabular-nums; }
	.totals dd { text-align: right; }
	.totals .big { font-size: 1.15rem; font-weight: 700; color: var(--paper-text); border-top: 2px solid var(--inv); padding-top: 0.3rem; }
	.notes { margin-top: 1.5rem; }
	.pay { margin-top: 1.5rem; padding: 0.8rem 1rem; background: var(--paper-soft); border-left: 3px solid var(--inv); }
	@media (max-width: 600px) {
		.page { padding: 1.2rem; }
		header { flex-direction: column; gap: 1rem; }
		.title { text-align: left; }
		.title dl { justify-content: start; }
	}
	@media print {
		:global(html), :global(body) { background: var(--paper) !important; }
		.bar { display: none; }
		.page { box-shadow: none; margin: 0; max-width: none; padding: 0; }
		th, .pay { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
		@page { margin: 16mm; }
	}
</style>
