<script lang="ts">
	// "Coming up, next 14 days" (batch X-1): bills not paid yet, dated later costs and your next
	// payday, soonest first. Amounts are the ones you entered on Plan. The payday has no amount:
	// the app doesn't guess one.
	import { formatMoney, type Area } from '#lib/money.ts';
	import type { Upcoming } from '#lib/money-month.ts';
	import { exactMoney } from '#lib/money-dash.ts';
	import { shortDate } from '#lib/days.ts';

	let { coming, today, labels }: { coming: Upcoming[]; today: string; labels: Record<Area, string> } = $props();
	const year = $derived(Number(today.slice(0, 4)));
	const when = (on: string) => (on === today ? 'Today' : shortDate(on, year));
</script>

<section class="mcard" aria-label="Coming up in the next 14 days">
	<div class="head">
		<h2 class="mlabel">Coming up, next 14 days</h2>
		<a href="/money/plan?tab=bills">All bills →</a>
	</div>
	{#if coming.length}
		<ul>
			{#each coming as c, i (`${c.on}|${c.kind}|${c.label}|${i}`)}
				<li class:pay={c.kind === 'payday'}>
					<span class="on">{when(c.on)}</span>
					<span class="name" title={c.label}>{c.label}</span>
					{#if c.cents !== null}<span class="fig amt" title={formatMoney(c.cents)}>{exactMoney(c.cents)}</span>{:else}<span class="amt none">money in</span>{/if}
					<span class="side">{#if c.side}<strong>{labels[c.side]}</strong>{/if}{c.kind === 'cost' ? `${c.side ? ' · ' : ''}one-off or yearly cost` : c.kind === 'payday' ? 'from your pay cycle in Settings' : ''}</span>
				</li>
			{/each}
		</ul>
		<p class="mnote">From your bills and dated budget lines on Plan. A bill drops off once its payment is found.</p>
	{:else}
		<p class="mnote">Nothing due in the next 14 days. Bills and dated costs on <a href="/money/plan?tab=bills">Plan</a> show here as they come up.</p>
	{/if}
</section>

<style>
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
	.head a { font-size: 0.82rem; }
	ul { list-style: none; margin: 0 0 0.6rem; padding: 0 0 0.25rem; display: flex; gap: 0.6rem; overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
	li { flex: 1 0 8.5rem; min-width: 0; max-width: 14rem; display: flex; flex-direction: column; background: var(--panel-2); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem 0.75rem; box-sizing: border-box; }
	.on { font-size: 0.75rem; color: var(--muted); }
	.name { margin-top: 0.45rem; font-size: 0.88rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.amt { margin-top: 0.25rem; font-size: 1rem; font-weight: 600; }
	.amt.none { font-size: 0.82rem; font-weight: 400; color: var(--muted); }
	.side { margin-top: 0.3rem; font-size: 0.72rem; color: var(--muted); }
	.side strong { font-weight: 700; color: var(--text); }
</style>
