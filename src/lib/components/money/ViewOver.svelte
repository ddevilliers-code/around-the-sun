<script lang="ts">
	// "Over or under" (batch X-1): every limit on one side as a bar, red and orange first.
	import { formatMoney } from '#lib/money.ts';
	import { overUnderRows, rowWords, statusWord } from '#lib/money-month.ts';
	import { monthWords, wholeDollars, type DashSide } from '#lib/money-dash.ts';
	import StatusBar from './StatusBar.svelte';
	import StatusTag from './StatusTag.svelte';

	let { s, today }: { s: DashSide; today: string } = $props();
	const fmt = wholeDollars;
	const year = $derived(Number(today.slice(0, 4)));
	const rows = $derived(overUnderRows(s.month));
	const loud = (r: { status: string }) => r.status === 'warn' || r.status === 'over';
</script>

{#if rows.length}
	<div class="rows">
		{#each rows as r (r.key)}
			<div>
				<div class="top">
					<span class="name">{r.label}</span>
					<span class="right">
						{#if loud(r)}<StatusTag status={r.status} text={statusWord(r)} />{/if}
						<span class="of" title="{formatMoney(r.spent)} spent of {formatMoney(r.limit)}"><span class="fig">{fmt(r.spent)}</span>{' '}<span class="word">of</span>{' '}<span class="fig lim">{fmt(r.limit)}</span></span>
					</span>
				</div>
				<StatusBar spent={r.spent} limit={r.limit} status={r.status} />
				<p class="words">{rowWords(r, year, fmt)}</p>
			</div>
		{/each}
	</div>
	<p class="mnote foot">Everything with a limit {monthWords(s.month.clock, today)}. Red and orange always come first.</p>
{:else}
	<p class="mnote">No limits on this side yet. <a href="/money/plan">Add budget lines on Plan</a> and they’ll show here.</p>
{/if}

<style>
	.rows { display: flex; flex-direction: column; gap: 0.8rem; }
	.top { display: flex; justify-content: space-between; align-items: center; gap: 0.25rem 0.6rem; flex-wrap: wrap; margin-bottom: 0.35rem; }
	.name { font-size: 0.88rem; font-weight: 600; }
	.right { display: inline-flex; align-items: center; gap: 0.6rem; }
	.of { white-space: nowrap; font-size: 0.85rem; }
	.of .fig { font-weight: 500; }
	.word, .lim { color: var(--muted); }
	.words { margin: 0.3rem 0 0; font-size: 0.78rem; color: var(--muted); }
	.foot { margin-top: 0.9rem; }
</style>
