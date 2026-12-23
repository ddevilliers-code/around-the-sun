<script lang="ts">
	// "Ways to look at this month" (batch X-1; Dave, 23 Dec 2026: "multiple different ways to view
	// what I'm spending… like pie charts"). Four views of the same month, one press to switch,
	// both sides side by side. Which one is open is remembered on this device only. Every figure
	// is also in words, and each view says where its figures come from.
	import { onMount } from 'svelte';
	import type { Area } from '#lib/money.ts';
	import { monthLabel } from '#lib/money-month.ts';
	import type { DashSide } from '#lib/money-dash.ts';
	import { remember, remembered } from '#lib/device.ts';
	import Donut from './Donut.svelte';
	import PaceLine from './PaceLine.svelte';
	import ViewInOut from './ViewInOut.svelte';
	import ViewOver from './ViewOver.svelte';

	interface Props {
		sides: { personal: DashSide; business: DashSide };
		today: string;
		/** On a phone only one side's detail is shown at a time. */
		show: Area;
		isThisMonth: boolean;
		month: string;
	}
	let { sides, today, show, isThisMonth, month }: Props = $props();

	const VIEWS = [
		['over', 'Over or under'],
		['share', 'Where it went'],
		['pace', 'Pace'],
		['inout', 'In and out']
	] as const;
	type View = (typeof VIEWS)[number][0];
	const VIEW_KEY = 'ats-money-view';
	const SPAN_KEY = 'ats-money-inout';

	let view = $state<View>('over');
	let span = $state<'months' | 'weeks'>('months');
	onMount(() => {
		const v = remembered(VIEW_KEY);
		if (VIEWS.some(([k]) => k === v)) view = v as View;
		if (remembered(SPAN_KEY) === 'weeks') span = 'weeks';
	});
	const pick = (v: View) => {
		view = v;
		remember(VIEW_KEY, v === 'over' ? null : v);
	};
	const pickSpan = (v: 'months' | 'weeks') => {
		span = v;
		remember(SPAN_KEY, v === 'months' ? null : v);
	};
	const both = $derived([sides.personal, sides.business]);
</script>

<section class="mcard views" aria-label="Ways to look at {isThisMonth ? 'this month' : monthLabel(month)}">
	<div class="head">
		<h2 class="mlabel">Ways to look at {isThisMonth ? 'this month' : monthLabel(month)}</h2>
		<div class="tabs" role="group" aria-label="Choose a view">
			{#each VIEWS as [k, name] (k)}
				<button type="button" class="mbtn" class:on={view === k} aria-pressed={view === k} onclick={() => pick(k)}>{name}</button>
			{/each}
		</div>
	</div>
	{#if view === 'inout'}
		<div class="span" role="group" aria-label="How far back">
			<button type="button" class="mbtn small" class:on={span === 'months'} aria-pressed={span === 'months'} onclick={() => pickSpan('months')}>Last 6 months</button>
			<button type="button" class="mbtn small" class:on={span === 'weeks'} aria-pressed={span === 'weeks'} onclick={() => pickSpan('weeks')}>Last 8 weeks</button>
		</div>
	{/if}
	<div class="cols">
		{#each both as s (s.side)}
			<div class="col" class:other={s.side !== show} class:side-personal={s.side === 'personal'} class:side-business={s.side === 'business'}>
				<h3 class="side-mark">{s.label}</h3>
				{#if view === 'over'}
					<ViewOver {s} {today} />
				{:else if view === 'share'}
					<Donut {s} {today} />
				{:else if view === 'pace'}
					<PaceLine {s} {today} />
				{:else}
					<ViewInOut {s} {today} {span} />
				{/if}
			</div>
		{/each}
	</div>
</section>

<style>
	.head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem 1.25rem; flex-wrap: wrap; margin-bottom: 1.1rem; }
	.tabs, .span { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.span { margin: -0.4rem 0 1rem; }
	.mbtn.small { min-height: 2.25rem; font-size: 0.78rem; font-weight: 600; }
	.cols { display: flex; flex-wrap: wrap; gap: 1.5rem 2.1rem; }
	.col { flex: 1 1 23.75rem; min-width: 0; }
	h3 { margin: 0 0 0.75rem; font-family: var(--font); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text); }
	@media (max-width: 899px) {
		.col.other { display: none; }
		/* All four choices in view, two by two (a row that scrolls sideways hides the last one). */
		.tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
	}
</style>
