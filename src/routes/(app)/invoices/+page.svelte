<script lang="ts">
	import { enhance } from '$app/forms';
	import { addForm } from '#lib/forms.ts';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import {
		EMPTY_PROFILE,
		LOGO_MAX_BYTES,
		STATUS_LABEL,
		TERMS_RULES,
		UNITS,
		clientLabel,
		financialYear,
		formatAbn,
		formatMoney,
		fyLabel,
		longDate,
		overdueDays,
		owingOn,
		setAsideCents,
		taxYearSummary,
		whoOwes,
		taxYears
	} from '#lib/invoices.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const p = $derived(data.profile ?? EMPTY_PROFILE);

	// Logo: "keep" what's saved, "remove" it, or a new picture (checked again on the server).
	let logo = $state('keep');
	let logoNote = $state('');
	const logoPreview = $derived(logo === 'remove' ? null : logo === 'keep' ? p.logo : logo);
	function pickLogo(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		logoNote = '';
		if (!file) return;
		if (!['image/png', 'image/jpeg'].includes(file.type)) {
			logoNote = 'Use a PNG or JPG picture.';
			return;
		}
		if (file.size > LOGO_MAX_BYTES) {
			logoNote = 'That picture is over 300 KB. Use a smaller one.';
			return;
		}
		const reader = new FileReader();
		reader.onload = () => (logo = String(reader.result));
		reader.readAsDataURL(file);
	}
	// ---- the list: overdue, search and filter ----
	const overdue = $derived(data.invoices.filter((i) => overdueDays(i, data.today) > 0));
	const overdueTotal = $derived(overdue.reduce((a, i) => a + owingOn(i), 0));
	// Batch L-2: who owes me (part-payments counted), and the set-aside reminder.
	const owers = $derived(whoOwes(data.invoices, data.today));
	const pct = $derived(p.set_aside_pct ?? 0);
	let search = $state('');
	let show = $state('all');
	const shown = $derived(
		data.invoices.filter((i) => {
			const q = search.trim().toLowerCase();
			if (q && !`${i.number} ${i.client}`.toLowerCase().includes(q)) return false;
			if (show === 'overdue') return overdueDays(i, data.today) > 0;
			return show === 'all' || i.status === show;
		})
	);

	// ---- tax time ----
	const thisFy = $derived(financialYear(data.today));
	const years = $derived(taxYears(data.invoices, thisFy));
	// svelte-ignore state_referenced_locally
	let fy = $state(financialYear(data.today));
	const year = $derived(taxYearSummary(data.invoices, fy));
	const thisYear = $derived(taxYearSummary(data.invoices, thisFy));

	let termsRule = $state('days');
	$effect(() => {
		termsRule = p.terms_rule ?? 'days';
	});

	const afterProfile = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		logo = 'keep';
	};
</script>

<main>
	<h1>Invoices</h1>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	{#if !data.profile}
		<p class="intro">Start with your business details below (name, ABN, logo, how to get paid). You fill them in once; every invoice uses them.</p>
	{:else}
		<Fold key="invoice-new" title="New invoice" class="new" keep>
			{#if data.clients.length}
				<form method="POST" action="?/create" class="row">
					<label class="grow">
						<span class="label">New invoice for</span>
						<select name="client_id" required>
							{#each data.clients as c (c.id)}<option value={c.id}>{clientLabel(c)}</option>{/each}
						</select>
					</label>
					<button class="primary first">Start invoice</button>
				</form>
			{:else}
				<p class="small">Add a client below, then you can start your first invoice.</p>
			{/if}
		</Fold>

		{#if data.owed > 0}
			<p class="owed">
				Owed to you: <strong>{formatMoney(data.owed)}</strong> <span class="small">(sent, not paid yet)</span>
				{#if overdueTotal > 0}<br /><span class="late">{formatMoney(overdueTotal)} of it is overdue ({overdue.length} invoice{overdue.length === 1 ? '' : 's'})</span>{/if}
			</p>
			{#if owers.length}
				<details class="owers">
					<summary>Who owes me ({owers.length})</summary>
					<ul>
						{#each owers as o (o.client)}
							<li>
								<span class="grow">{o.client} <span class="small">({o.count} invoice{o.count === 1 ? '' : 's'})</span></span>
								<strong>{formatMoney(o.owing)}</strong>
								{#if o.overdue}<span class="late">{o.overdue} day{o.overdue === 1 ? '' : 's'} overdue</span>{/if}
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		{/if}
		{#if data.setAside.totals.received > 0}
			<!-- Batch R-1: the ATO estimate first, your flat % and super beside it. -->
			<p class="small aside">Put aside this financial year ({fyLabel(thisFy)}), from {formatMoney(data.setAside.totals.received)} received: <strong>{formatMoney(data.setAside.totals.invoiceTax)}</strong> for tax (ATO estimate){#if data.setAside.flatPct > 0}{` · flat ${data.setAside.flatPct}%: ${formatMoney(data.setAside.totals.flat)}`}{/if}{#if data.setAside.superPct > 0}{` · super ${data.setAside.superPct}%: ${formatMoney(data.setAside.totals.super)}`}{/if}. Estimates, not tax advice (tax rates: ATO, {data.setAside.source.date}); the app never moves money. <a href="/money/tax">See the sum</a></p>
		{/if}

		{#if data.invoices.length}
			<Fold key="invoice-list" title="Your invoices" note={`// ${data.invoices.length}`} keep>
			{#if data.invoices.length > 3}
				<div class="row find">
					<label class="grow"><span class="label">Find</span><input type="search" bind:value={search} placeholder="Number or client" /></label>
					<label>
						<span class="label">Show</span>
						<select bind:value={show}>
							<option value="all">All</option>
							<option value="draft">Drafts</option>
							<option value="sent">Sent (not paid)</option>
							<option value="overdue">Overdue</option>
							<option value="paid">Paid</option>
							<option value="cancelled">Cancelled</option>
						</select>
					</label>
				</div>
			{/if}
			<ul class="list">
				{#each shown as i (i.id)}
					{@const late = overdueDays(i, data.today)}
					<li>
						<a href="/invoices/{i.id}">
							<span class="num">{i.number}</span>
							<span class="who">{i.client}<span class="small">&nbsp;· {longDate(i.issue_date)}</span></span>
							<span class="amt">{formatMoney(i.total)}</span>
							{#if late}
								<span class="status late">Overdue · {late} day{late === 1 ? '' : 's'}</span>
							{:else}
								<span class="status s-{i.status}">{STATUS_LABEL[i.status]}</span>
							{/if}
						</a>
					</li>
				{:else}
					<li class="small">Nothing matches.</li>
				{/each}
			</ul>
			</Fold>
		{:else if data.clients.length}
			<p class="small">No invoices yet.</p>
		{/if}
	{/if}

	<Fold key="invoice-clients" title="Clients" note={data.clients.length ? `// ${data.clients.length}` : ''} open={!!data.profile && !data.clients.length}>
		<ul class="clients">
			{#each data.clients as c (c.id)}
				<li>
					<details>
						<summary>{clientLabel(c)}{#if c.email}<span class="small"> · {c.email}</span>{/if}</summary>
							<form method="POST" action="?/updateClient" use:enhance={addForm} class="grid">
								<input type="hidden" name="id" value={c.id} />
								<label><span class="label">First name</span><input name="first_name" value={c.first_name} maxlength="60" autocomplete="off" /></label>
								<label><span class="label">Last name</span><input name="last_name" value={c.last_name} maxlength="60" autocomplete="off" /></label>
								<label class="wide"><span class="label">Company (leave blank for a person)</span><input name="company" value={c.company} maxlength="120" autocomplete="off" /></label>
								<label><span class="label">Email</span><input name="email" type="email" value={c.email} maxlength="200" /></label>
							<label class="wide"><span class="label">Address</span><textarea name="address" rows="2" maxlength="400">{c.address}</textarea></label>
							<label><span class="label">ABN (if they have one)</span><input name="abn" value={c.abn} maxlength="20" inputmode="numeric" /></label>
							<div class="actions wide">
								<button class="primary">Save</button>
								<button class="quiet" formaction="?/deleteClient" onclick={(e) => { if (!confirm(`Remove ${clientLabel(c)}?`)) e.preventDefault(); }}>Remove</button>
							</div>
						</form>
					</details>
				</li>
			{/each}
		</ul>
		<details class="add" open={!data.clients.length}>
			<summary>+ Add a client</summary>
			<form method="POST" action="?/addClient" use:enhance={addForm} class="grid">
				<label><span class="label">First name</span><input name="first_name" maxlength="60" autocomplete="off" /></label>
					<label><span class="label">Last name</span><input name="last_name" maxlength="60" autocomplete="off" /></label>
					<label class="wide"><span class="label">Company (leave blank for a person)</span><input name="company" maxlength="120" autocomplete="off" placeholder="If it's a company, the person above is your contact there" /></label>
					<label><span class="label">Email</span><input name="email" type="email" maxlength="200" placeholder="accounts@…" /></label>
				<label class="wide"><span class="label">Address</span><textarea name="address" rows="2" maxlength="400"></textarea></label>
				<label><span class="label">ABN (if they have one)</span><input name="abn" maxlength="20" inputmode="numeric" /></label>
				<div class="actions wide"><button class="primary">Add client</button></div>
			</form>
		</details>
	</Fold>

	<Fold key="invoice-services" title="Saved services and rates" note={data.services.length ? `// ${data.services.length}` : ''}>
		<p class="small">What you charge for, like "Support work, $45 per hour". On an invoice, tap one to add it as a line.</p>
		<ul class="clients">
			{#each data.services as s (s.id)}
				<li>
					<details>
						<summary>{s.name} <span class="small">· {formatMoney(s.unit_cents)}{s.unit ? ` per ${s.unit}` : ''}</span></summary>
						<form method="POST" action="?/updateService" use:enhance={addForm} class="grid">
							<input type="hidden" name="id" value={s.id} />
							<label class="wide"><span class="label">Name</span><input name="name" value={s.name} maxlength="80" required /></label>
							<label><span class="label">Rate ($)</span><input name="rate" value={(s.unit_cents / 100).toFixed(2)} inputmode="decimal" required /></label>
							<label>
								<span class="label">Per</span>
								<select name="unit">{#each UNITS.filter(Boolean) as u (u)}<option value={u} selected={u === s.unit}>{u}</option>{/each}</select>
							</label>
							<div class="actions wide">
								<button class="primary">Save</button>
								<button class="quiet" formaction="?/deleteService" onclick={(e) => { if (!confirm(`Remove ${s.name}?`)) e.preventDefault(); }}>Remove</button>
							</div>
						</form>
					</details>
				</li>
			{/each}
		</ul>
		<details class="add" open={!data.services.length}>
			<summary>+ Add a service</summary>
			<form method="POST" action="?/addService" use:enhance={addForm} class="grid">
				<label class="wide"><span class="label">Name</span><input name="name" maxlength="80" required placeholder="e.g. Support work" /></label>
				<label><span class="label">Rate ($)</span><input name="rate" inputmode="decimal" required placeholder="45.00" /></label>
				<label>
					<span class="label">Per</span>
					<select name="unit">{#each UNITS.filter(Boolean) as u (u)}<option value={u}>{u}</option>{/each}</select>
				</label>
				<div class="actions wide"><button class="primary">Add service</button></div>
			</form>
		</details>
	</Fold>

	{#if data.invoices.some((i) => i.status !== 'draft')}
		<Fold key="invoice-tax" title="Tax year">
			<div class="row">
				<label>
					<span class="label">Financial year (1 July – 30 June)</span>
					<select bind:value={fy}>{#each years as y (y)}<option value={y}>{fyLabel(y)}{y === thisFy ? ' (this year)' : ''}</option>{/each}</select>
				</label>
				<a class="button quiet" href="/invoices/export?fy={fy}" download>Download spreadsheet (CSV)</a>
			</div>
			<dl class="year">
				<dt>Invoiced <span class="small">({year.count} sent or paid, dated this year)</span></dt><dd>{formatMoney(year.invoiced)}</dd>
				<dt>Money received <span class="small">(by the date it arrived)</span></dt><dd>{formatMoney(year.received)}</dd>
				<dt>Still owed from this year</dt><dd>{formatMoney(year.owing)}</dd>
				{#if pct > 0}<dt>To put aside <span class="small">({pct}% of money received)</span></dt><dd>{formatMoney(setAsideCents(year.received, pct))}</dd>{/if}
				{#if year.gst > 0}<dt>GST on those invoices</dt><dd>{formatMoney(year.gst)}</dd>{/if}
			</dl>
			<p class="small">Cancelled invoices and drafts aren't counted. The spreadsheet opens in Excel, Numbers or Google Sheets, ready for your accountant or tax return. This is a summary of your invoices, not tax advice.</p>
		</Fold>
	{/if}

	<Fold key="invoice-business" title="Your business details" open={!data.profile}>
		<form method="POST" action="?/profile" use:enhance={afterProfile} class="grid" enctype="multipart/form-data">
			<label><span class="label">Business or trading name</span><input name="name" value={p.name} maxlength="120" required /></label>
			<label><span class="label">ABN</span><input name="abn" value={formatAbn(p.abn)} maxlength="20" inputmode="numeric" placeholder="11 digits" /></label>
			<label class="wide"><span class="label">Address</span><textarea name="address" rows="2" maxlength="400">{p.address}</textarea></label>
			<label><span class="label">Email</span><input name="email" type="email" value={p.email} maxlength="200" /></label>
			<label><span class="label">Phone</span><input name="phone" type="tel" value={p.phone} maxlength="40" /></label>
			<label class="wide">
				<span class="label">How to pay you (printed on the invoice)</span>
				<textarea name="pay_details" rows="3" maxlength="600" placeholder="Bank transfer: BSB 000-000, Account 12345678. Please use the invoice number as the reference.">{p.pay_details}</textarea>
			</label>
			<!-- Batch L-1: optional PayID, printed with the invoice number as the reference. -->
			<label class="wide">
				<span class="label">PayID (optional: your phone, email or ABN registered as a PayID)</span>
				<input name="payid" value={p.payid ?? ''} maxlength="120" autocomplete="off" />
			</label>
			<!-- Batch L-2: a reminder of how much of each payment to keep for tax. Never moves money.
			     Batch R-1: shown beside the ATO estimate, for comparison. -->
			<label>
				<span class="label">Flat % to compare with the ATO estimate (0 = off)</span>
				<input name="set_aside_pct" type="number" min="0" max="60" step="1" inputmode="numeric" value={p.set_aside_pct ?? 0} />
			</label>

			<div class="wide logo-row">
				<div>
					<span class="label">Logo (PNG or JPG, under 300 KB)</span>
					<input type="file" accept="image/png,image/jpeg" onchange={pickLogo} />
					{#if logoNote}<p class="warn">{logoNote}</p>{/if}
					{#if logoPreview}<button type="button" class="quiet" onclick={() => (logo = 'remove')}>Remove logo</button>{/if}
				</div>
				{#if logoPreview}<img src={logoPreview} alt="Your logo" class="logo" />{/if}
				<input type="hidden" name="logo" value={logo} />
			</div>

			<label><span class="label">Invoice colour</span><input name="accent" type="color" value={p.accent} class="colour" /></label>
			<label class="check"><input name="gst_registered" type="checkbox" checked={p.gst_registered} /> Registered for GST <span class="small">(invoices say "Tax invoice" and add 10% GST)</span></label>
			<label><span class="label">Invoice number starts with</span><input name="prefix" value={p.prefix} maxlength="12" /></label>
			<label><span class="label">Next invoice number</span><input name="next_number" type="number" min="1" max="999999" value={p.next_number} required /></label>
			<label>
					<span class="label">Payment is due</span>
					<select name="terms_rule" bind:value={termsRule}>{#each TERMS_RULES as t (t.value)}<option value={t.value}>{t.label}</option>{/each}</select>
				</label>
				{#if termsRule === 'days'}
					<label><span class="label">Days after the invoice date (0 = on receipt)</span><input name="terms_days" type="number" min="0" max="120" value={p.terms_days} required /></label>
				{:else}
					<input type="hidden" name="terms_days" value={p.terms_days} />
				{/if}
				<label class="wide">
					<span class="label">Usual notes (added to each new invoice; you can change them per invoice)</span>
					<textarea name="default_notes" rows="2" maxlength="1000" placeholder="e.g. Thanks for your business.">{p.default_notes ?? ''}</textarea>
				</label>
			<div class="actions wide"><button class="primary">Save business details</button></div>
		</form>
	</Fold>
</main>

<style>
	main { max-width: 52rem; margin: 0; padding: 0 var(--page-pad); }
	.intro { background: var(--panel); border-left: 3px solid var(--accent); padding: 0.7rem 0.9rem; border-radius: var(--radius); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 0.2rem; }
	.row { display: flex; gap: 0.6rem; align-items: end; flex-wrap: wrap; }
	.grow { flex: 1 1 12rem; }
	select, input:not([type='checkbox']):not([type='file']):not([type='color']), textarea {
		width: 100%; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius);
	}
	textarea { resize: vertical; }
	button { font: inherit; cursor: pointer; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; }
	/* Batch Z-3: one filled button (Start invoice); the forms' own Save and Add are outlined. */
	.primary { border: 1px solid var(--accent); background: none; color: var(--accent-text); font-weight: 600; }
	.primary.first { background: var(--accent); color: var(--on-accent); }
	h1 { margin: 0.35rem 0 0.5rem; font-size: var(--t-title); line-height: 1.15; }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.owed { margin: 1rem 0 0.25rem; }
	.owers summary { cursor: pointer; font-size: 0.85rem; color: var(--muted); padding: 0.3rem 0; }
	.owers ul { list-style: none; padding: 0; margin: 0 0 0.5rem; }
	.owers li { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: baseline; padding: 0.35rem 0; border-bottom: 1px solid var(--line); font-size: 0.9rem; }
	.owers .grow { flex: 1; }
	.list { list-style: none; padding: 0; margin: 0.75rem 0 0; }
	.list a {
		display: grid; grid-template-columns: auto 1fr auto auto; gap: 0.75rem; align-items: center;
		padding: 0.65rem 0.25rem; border-bottom: 1px solid var(--line); color: var(--text); text-decoration: none;
	}
	.num { font-family: var(--font-mono); font-size: 0.85rem; }
	.who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.amt { font-variant-numeric: tabular-nums; }
	.status { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
	.s-sent { color: var(--hot-text); }
	.s-paid { color: var(--rank-lo); }
	.late { color: var(--danger); }
	.find { margin-top: 0.75rem; }
	.button { display: inline-flex; align-items: center; text-decoration: none; box-sizing: border-box; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; }
	.year { display: grid; grid-template-columns: 1fr auto; gap: 0.35rem 1rem; margin: 0.9rem 0 0.5rem; }
	.year dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
	@media (max-width: 520px) {
		.list a { grid-template-columns: 1fr auto; }
		.num { grid-column: 1; }
		.status { text-align: right; }
	}
	.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.7rem; margin-top: 0.6rem; }
	.wide { grid-column: 1 / -1; }
	@media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
	.actions { display: flex; gap: 0.6rem; }
	.check { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; align-self: end; padding-bottom: 0.5rem; }
	.check input { width: 1.2rem; height: 1.2rem; }
	.colour { width: 4rem; height: 2.5rem; padding: 0.15rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); }
	.logo-row { display: flex; gap: 1rem; align-items: center; justify-content: space-between; flex-wrap: wrap; }
	.logo-row > div { display: grid; gap: 0.4rem; }
	.logo { max-width: 10rem; max-height: 5rem; background: #fff; padding: 0.4rem; border-radius: var(--radius); }
	.warn { color: var(--danger); margin: 0; font-size: 0.85rem; }
	.clients { list-style: none; padding: 0; margin: 0; }
	.clients li { border-bottom: 1px solid var(--line); padding: 0.5rem 0; }
	.clients summary, .add summary { cursor: pointer; font-weight: 600; }
	.add { margin-top: 0.75rem; }
</style>
