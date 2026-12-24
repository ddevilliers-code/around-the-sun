<script lang="ts">
	// Money's dashboard (batch X-1; Dave, 23 Dec 2026: "the dashboard should have all my
	// information… personal and business… side by side… total budgeted and then what I'm
	// actually spending per month, pretty front and center for both sides").
	//
	// Top to bottom: this week's money, the quick checks, Personal | Business (the big figure,
	// one bar, three boxes that open), four ways to look at the month, what's coming up, and
	// each side's accounts with Cash. Colour means one thing only: green on track, orange close
	// to the limit or heading over, red over. Every sum is worked out on the server
	// (src/lib/server/money/dashboard.ts) from recorded transactions, bills and budget lines.
	// Nothing here moves money.
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import type { Area } from '#lib/money.ts';
	import { shortDate } from '#lib/days.ts';
	import { remember, remembered } from '#lib/device.ts';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import AccountsCard from '#lib/components/money/AccountsCard.svelte';
	import ComingUp from '#lib/components/money/ComingUp.svelte';
	import FirstTimeCheck from '#lib/components/money/FirstTimeCheck.svelte';
	import MiniScore from '#lib/components/money/MiniScore.svelte';
	import Scoreboard from '#lib/components/money/Scoreboard.svelte';
	import StatusIcon from '#lib/components/money/StatusIcon.svelte';
	import ViewsCard from '#lib/components/money/ViewsCard.svelte';
	import WeekStrip from '#lib/components/money/WeekStrip.svelte';

	let { data, form }: PageProps = $props();

	// On a phone both totals stay on top and one switch flips the detail below. The choice is the
	// same one Sort and Plan remember.
	const AREA_KEY = 'ats-money-area';
	let show = $state<Area>('personal');
	// The week strip's Cash step links to #cash: on a phone, show the side the cash is on first.
	const toCash = () => {
		if (location.hash !== '#cash') return;
		show = data.cash[0]?.area ?? 'personal';
		requestAnimationFrame(() => document.getElementById('cash')?.scrollIntoView({ block: 'start' }));
	};
	onMount(() => {
		if (remembered(AREA_KEY) === 'business') show = 'business';
		toCash();
		// The daily bank read, quietly in the background when it's due.
		if (data.bank.syncDue) fetch('/money/sync', { method: 'POST' }).then((r) => r.json()).then((j) => j.ran && invalidateAll()).catch(() => {});
	});
	const pickSide = (a: Area) => {
		show = a;
		remember(AREA_KEY, a);
	};

	const p = $derived(data.sides.personal);
	const b = $derived(data.sides.business);
	const clock = $derived(p.month.clock);
	const year = $derived(Number(data.today.slice(0, 4)));
	const labels = $derived({ personal: p.label, business: b.label });
	const when = $derived(data.isThisMonth ? 'This month' : data.monthName);
</script>

<svelte:window onhashchange={toCash} />

<main class="dash">
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<section class="mcard week" aria-label="This week’s money">
		<h2 class="mlabel">This week’s money</h2>
		<WeekStrip steps={data.steps} />
	</section>

	<FirstTimeCheck first={data.firstTime} />

	<div class="minis">
		<MiniScore s={p} />
		<MiniScore s={b} />
	</div>

	<div class="lead">
		<span class="mlabel">{when} · tap a box to open it</span>
		<span class="key" aria-label="What the colours mean">
			<!-- Batch Y-1: each side has its own colour for "on track" (Personal green, the business blue). -->
			<span class="side-personal"><StatusIcon status="ok" size={12} /> On track, {p.label}</span>
			<span class="side-business"><StatusIcon status="ok" size={12} /> On track, {b.label}</span>
			<span><StatusIcon status="warn" size={12} /> Close, or heading over</span>
			<span><StatusIcon status="over" size={12} /> Over</span>
		</span>
	</div>
	{#if !data.isThisMonth}
		<p class="mnote lead-note">
			{#if clock.finished}
				{data.monthName}, {shortDate(data.bounds.from, year)} to {shortDate(data.bounds.to, year)}, measured against today’s limits: the app doesn’t keep a history of old limits.
			{:else}
				{data.monthName} hasn’t started: this shows what’s planned to fall due in it.
			{/if}
		</p>
	{/if}

	<div class="switch">
		<span class="mlabel">Show the detail for</span>
		<span class="sides" role="group" aria-label="Show the detail for">
			<button type="button" class="mbtn side-personal side-mark" class:on={show === 'personal'} aria-pressed={show === 'personal'} onclick={() => pickSide('personal')}>{p.label}</button>
			<button type="button" class="mbtn side-business side-mark" class:on={show === 'business'} aria-pressed={show === 'business'} onclick={() => pickSide('business')}>{b.label}</button>
		</span>
	</div>

	<div class="pair scores">
		<div class="half" class:other={show !== 'personal'}><Scoreboard s={p} today={data.today} /></div>
		<div class="half" class:other={show !== 'business'}><Scoreboard s={b} today={data.today} tax={data.isThisMonth ? data.tax : null} /></div>
	</div>

	<ViewsCard sides={data.sides} today={data.today} {show} isThisMonth={data.isThisMonth} month={data.month} />

	<div class="coming"><ComingUp coming={data.coming} today={data.today} {labels} /></div>

	<div class="pair accounts">
		<div class="half" class:other={show !== 'personal'}><AccountsCard {data} side="personal" label={p.label} /></div>
		<div class="half" class:other={show !== 'business'}><AccountsCard {data} side="business" label={b.label} /></div>
	</div>

	<p class="mnote foot">
		On track is green on the personal side and blue on the business side. Orange means close to the limit or heading over and red means over, on both; each has its own mark and words. The small pointer above an Everyday bar is where an even pace would be today.
		Figures are whole dollars here (hover, or open a box, for cents), worked out from your sorted transactions, bills and budget lines. Moves between your own accounts and other currencies are left out.
		A payment that matches a bill counts under that bill and nowhere else.
	</p>
</main>

<style>
	.dash { max-width: 76rem; margin: 0; padding: 0 var(--page-pad) 3rem; display: flex; flex-direction: column; gap: 0.9rem; }
	.dash > :global(*) { min-width: 0; }
	.week { padding: 0.75rem 1rem; display: flex; flex-direction: column; gap: 0.6rem; }
	.minis { display: none; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
	.lead { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem 1.25rem; flex-wrap: wrap; padding: 0.15rem 0.15rem 0; }
	.key { display: inline-flex; align-items: center; gap: 0.3rem 0.9rem; flex-wrap: wrap; font-size: 0.75rem; color: var(--muted); }
	.key span { display: inline-flex; align-items: center; gap: 0.3rem; white-space: nowrap; }
	.lead-note { margin: -0.4rem 0.15rem 0; }
	.switch { display: none; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; padding: 0.25rem 0.15rem 0; }
	.sides { display: inline-flex; gap: 0.4rem; }
	.pair { display: flex; flex-wrap: wrap; gap: 0.9rem; align-items: stretch; }
	.pair.accounts { align-items: flex-start; }
	.half { flex: 1 1 25rem; min-width: 0; }
	.foot { padding: 0 0.15rem; }
	@media (max-width: 899px) {
		.dash { padding: 0 0.75rem 3rem; gap: 0.75rem; }
		/* Both totals first on a phone, above this week's steps. */
		.minis { display: grid; order: -1; }
		.switch { display: flex; }
		.half.other { display: none; }
		/* On a phone a side's accounts sit with the rest of that side's detail; what's coming up follows. */
		.coming { order: 1; }
		.foot { order: 2; }
	}
</style>
