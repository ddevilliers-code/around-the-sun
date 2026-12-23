<script lang="ts">
	// A side's total, small: on a phone both sit side by side at the top of the Money dashboard
	// (batch X-1), so the two totals are seen in one go; the detail is below, one side at a time.
	import { formatMoney } from '#lib/money.ts';
	import { sideWords } from '#lib/money-month.ts';
	import { wholeDollars, type DashSide } from '#lib/money-dash.ts';
	import StatusBar from './StatusBar.svelte';
	import StatusTag from './StatusTag.svelte';

	let { s }: { s: DashSide } = $props();
	const fmt = wholeDollars;
	const m = $derived(s.month);
</script>

<section class="mcard mini side-edge" class:side-personal={s.side === 'personal'} class:side-business={s.side === 'business'} aria-label={s.label}>
	<h2 class="side-mark">{s.label}</h2>
	<p class="fig n" title={formatMoney(m.spent)}>{fmt(m.spent)}</p>
	{#if m.limit > 0}
		<p class="of">spent of <span class="fig">{fmt(m.limit)}</span> budgeted</p>
		<StatusBar spent={m.spent} limit={m.limit} status={m.status} size="small" />
		<p class="left">{m.spent > m.limit ? `${fmt(m.spent - m.limit)} over` : `${fmt(m.limit - m.spent)} ${m.clock.finished ? 'under' : 'left'}`}</p>
	{:else}
		<p class="of">spent, no budget yet</p>
	{/if}
	<div class="tag"><StatusTag status={m.status} text={sideWords(m, fmt)} /></div>
</section>

<style>
	.mini { padding: 0.75rem; }
	h2 { margin: 0; font-family: var(--font); font-size: 0.72rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.n { margin: 0.6rem 0 0; font-size: 1.55rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1; }
	.of { margin: 0.3rem 0 0.55rem; font-size: 0.78rem; color: var(--muted); }
	.left { margin: 0.55rem 0 0; font-size: 0.82rem; font-weight: 700; }
	.tag { margin-top: 0.5rem; }
	.tag :global(.tag) { white-space: normal; }
</style>
