<script lang="ts">
	// One side of the Money dashboard (batch X-1): Personal, or the business. The big "spent of
	// budgeted" figure, one bar, how it's going in words, then the three boxes. Underneath: the
	// money in so far and what's spare if you stick to the plan. Every figure is worked out on
	// the server from recorded transactions, bills and budget lines (src/lib/money-month.ts).
	import { formatMoney } from '#lib/money.ts';
	import { sideWords } from '#lib/money-month.ts';
	import { inWords, leftLine, monthWords, planCounted, planLine, usualMonths, wholeDollars, type DashSide } from '#lib/money-dash.ts';
	import type { DashData } from '#lib/server/money/dashboard.ts';
	import BoxRow from './BoxRow.svelte';
	import StatusBar from './StatusBar.svelte';
	import StatusTag from './StatusTag.svelte';

	interface Props {
		s: DashSide;
		today: string;
		/** The tax account check, on the business side of the month we're in. */
		tax?: DashData['tax'] | null;
	}
	let { s, today, tax = null }: Props = $props();

	const fmt = wholeDollars;
	const m = $derived(s.month);
	const year = $derived(Number(today.slice(0, 4)));
	const when = $derived(monthWords(m.clock, today));
	// Batch X-2: the plan page's own sum ("every dollar gets a job"), so the two screens agree.
	const plan = $derived(planLine(s.jobs, m));
	const counted = $derived(planCounted(s.jobs, s.side, fmt));
	const planHref = $derived(`/money/plan?side=${s.side}${m.clock.month === today.slice(0, 7) ? '' : `&m=${m.clock.month}`}`);
	const other = $derived(s.side === 'personal' ? 'the business' : 'your personal accounts');
</script>

<section class="mcard score side-edge" class:side-personal={s.side === 'personal'} class:side-business={s.side === 'business'} aria-label="{s.label}, {when}">
	<div class="head">
		<h2 class="side-mark">{s.label}</h2>
		<StatusTag status={m.status} text={sideWords(m, fmt)} />
	</div>

	<div class="top">
		{#if m.limit > 0}
			<p class="big" title="{formatMoney(m.spent)} spent of {formatMoney(m.limit)} budgeted">
				<span class="fig n">{fmt(m.spent)}</span>
				<span class="rest">spent of <span class="fig b">{fmt(m.limit)}</span> budgeted {when}</span>
			</p>
			<StatusBar spent={m.spent} limit={m.limit} status={m.status} size="big" />
			<p class="left">{leftLine(m, today, fmt)}</p>
		{:else}
			<p class="big" title="{formatMoney(m.spent)} spent"><span class="fig n">{fmt(m.spent)}</span> <span class="rest">spent {when}</span></p>
			<p class="left plain">No budget on this side yet, so there’s nothing to measure it against. <a href="/money/plan">Add budget lines on Plan</a></p>
		{/if}
	</div>

	<!-- On a phone the two totals sit side by side above; this card then starts at the boxes. -->
	<p class="mlabel phone-head side-mark">{s.label}: three boxes, tap one to open it</p>

	<div class="boxes">
		{#each m.boxes as b (b.id)}
			<BoxRow box={b} side={s.side} clock={m.clock} {year} />
		{/each}
	</div>

	<dl class="foot">
		<div>
			<dt class="mlabel">{m.clock.finished ? 'Money in' : 'Money in so far'}</dt>
			<dd title={formatMoney(s.moneyIn.total)}><span class="fig">{fmt(s.moneyIn.total)}</span>{#if s.moneyIn.total}{' '}<span class="w">{inWords(s.moneyIn, s.side, fmt)}</span>{:else}{' '}<span class="w">nothing has landed {when}</span>{/if}</dd>
		</div>
		{#if plan.kind === 'spare'}
			<div>
				<dt class="mlabel">{m.clock.finished ? 'Against the plan' : 'If you stick to the plan'}</dt>
				<dd title={formatMoney(plan.cents)}>
					<span class="fig">{fmt(plan.cents)}</span>{' '}<span class="w">spare{counted ? `, after ${counted}` : ''}.{#if plan.cents > 0}{' '}It has no job yet: <a href={planHref}>give it a job on Plan</a>{/if}</span>
				</dd>
			</div>
		{:else if plan.kind === 'short'}
			<div>
				<dt class="mlabel">{m.clock.finished ? 'Against the plan' : 'If you stick to the plan'}</dt>
				<dd title={formatMoney(plan.cents)}>
					<span class="fig">{fmt(plan.cents)}</span>{' '}<span class="w">short: {plan.words}{counted ? ` (counting ${counted})` : ''}. <a href={planHref}>See the plan</a></span>
					{#if s.usual && !m.clock.finished}{' '}<span class="w">A usual month brings in about {fmt(s.usual.cents)} (an estimate: the average of {usualMonths(s.usual.months)}).</span>{/if}
				</dd>
			</div>
		{/if}
		{#if tax}
			<div>
				<dt class="mlabel">Tax to put aside (estimate)</dt>
				<dd>
					{#if tax.check.state === 'short'}
						<span class="fig">{fmt(-tax.check.diff)}</span>{' '}<span class="w">still to move. <a href="/money/tax">See Tax</a></span>
					{:else if tax.check.state === 'even' || tax.check.state === 'ahead'}
						<span class="w">All put aside. <a href="/money/tax">See Tax</a></span>
					{:else if tax.check.state === 'no_balance'}
						<span class="w">Type your tax account’s balance on <a href="/money/setup">Setup</a> to check it.</span>
					{:else}
						<span class="fig">{fmt(tax.yearCents)}</span>{' '}<span class="w">this year. Give an account the Tax job on <a href="/money/setup">Setup</a> to check it’s there.</span>
					{/if}
				</dd>
			</div>
		{/if}
		{#if s.moneyIn.toOtherSide}
			<div>
				<dt class="mlabel">{s.side === 'business' ? 'Paid yourself' : 'Put into the business'}</dt>
				<dd title={formatMoney(s.moneyIn.toOtherSide)}><span class="fig">{fmt(s.moneyIn.toOtherSide)}</span>{' '}<span class="w">moved to {other}; not a cost</span></dd>
			</div>
		{/if}
	</dl>
</section>

<style>
	.score { display: flex; flex-direction: column; gap: 1rem; height: 100%; }
	.head { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; }
	h2 { margin: 0; font-family: var(--font); font-size: 0.82rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text); }
	.big { margin: 0 0 0.75rem; display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.25rem 0.6rem; }
	.n { font-size: 2.35rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1; }
	.rest { font-size: 0.95rem; color: var(--muted); }
	.b { font-weight: 600; color: var(--text); }
	.left { margin: 0.55rem 0 0; font-size: 0.95rem; font-weight: 700; }
	.left.plain { font-weight: 400; font-size: 0.85rem; color: var(--muted); margin-top: 0; }
	.phone-head { display: none; }
	.boxes { display: flex; flex-direction: column; gap: 0.95rem; border-top: 1px solid var(--line); padding-top: 0.9rem; }
	.foot { display: flex; flex-wrap: wrap; gap: 0.7rem 1.6rem; border-top: 1px solid var(--line); padding-top: 0.8rem; margin: auto 0 0; }
	.foot > div { min-width: 0; flex: 1 1 12rem; }
	.foot dd { margin: 0.25rem 0 0; font-size: 0.82rem; }
	.foot .fig { font-size: 0.95rem; font-weight: 600; }
	.w { color: var(--muted); }
	@media (max-width: 899px) {
		.top, .head { display: none; }
		.phone-head { display: block; }
		.boxes { border-top: none; padding-top: 0; }
	}
</style>
