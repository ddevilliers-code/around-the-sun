<script lang="ts">
	// The cooking guide by appliance (batch N-0). Rough times and settings, each with its
	// source and date and labelled an estimate. Beside meat, poultry and fish it shows the
	// Australian safe inside temperature (cooking.ts), which is what actually decides "done".
	import Fold from './Fold.svelte';
	import CookingGuides from './CookingGuides.svelte';
	import { APPLIANCES, COOK_CATEGORIES, cookRangeKey, cookRanges, cookSourceOf, searchCookTimes, type Appliance, type CookCategory } from '#lib/cooking-times.ts';
	import { COOKING_GUIDES, searchGuides } from '#lib/cooking.ts';
	import { remember, remembered } from '#lib/device.ts';
	import { onMount } from 'svelte';

	let appliance = $state<Appliance | ''>('');
	let query = $state('');
	let category = $state<CookCategory | ''>('');
	onMount(() => {
		const saved = remembered('ats-cook-appliance');
		if (APPLIANCES.some((a) => a.value === saved)) appliance = saved as Appliance;
	});
	const pick = (a: Appliance | '') => {
		appliance = a;
		category = '';
		remember('ats-cook-appliance', a);
	};
	const found = $derived(searchCookTimes(query, appliance));
	// The kinds of food this appliance has rows for: the quick filter under the search box.
	const kinds = $derived(COOK_CATEGORIES.filter((c) => found.some((t) => t.category === c.value)));
	const groups = $derived(COOK_CATEGORIES.map((c) => ({ ...c, items: found.filter((t) => t.category === c.value).sort((x, y) => x.food.localeCompare(y.food)) })).filter((g) => g.items.length && (!category || g.value === category)));
	// Batch Q-1: one combined line where two makers list the same food (lowest to highest of what they print).
	const ranges = $derived(cookRanges(found));
	const safeTemps = $derived(searchGuides(query));
	const guide = (key: string | undefined) => COOKING_GUIDES.find((g) => g.key === key);
	const applianceLabel = (v: string) => APPLIANCES.find((a) => a.value === v)?.label ?? v;
</script>

<div class="row apps" role="group" aria-label="Appliance">
	<button type="button" class:on={!appliance} aria-pressed={!appliance} onclick={() => pick('')}>All</button>
	{#each APPLIANCES as a (a.value)}
		<button type="button" class:on={appliance === a.value} aria-pressed={appliance === a.value} onclick={() => pick(a.value)}><span aria-hidden="true">{a.icon}</span> {a.label}</button>
	{/each}
</div>
<label class="search">Search <input type="search" bind:value={query} placeholder="chicken, broccoli, rice…" /></label>
{#if kinds.length > 1}
	<div class="row apps" role="group" aria-label="Kind of food">
		<button type="button" class:on={!category} aria-pressed={!category} onclick={() => (category = '')}>Everything</button>
		{#each kinds as k (k.value)}
			<button type="button" class:on={category === k.value} aria-pressed={category === k.value} onclick={() => (category = k.value)}>{k.label}</button>
		{/each}
	</div>
{/if}
<p class="small">All times are <strong>estimates</strong>: sizes, cuts and appliances differ. Where two makers list the same food, one line on top gives the range and each maker keeps its own line and source underneath. For meat, poultry and fish, the safe temperature in the centre is what counts: check it with a food thermometer.</p>

{#each groups as g (category + g.value)}
	<Fold key={category ? `food-cook-only-${g.value}` : `food-cook-${g.value}`} title={g.label} note={`// ${g.items.length}`} level="h3" open={category === g.value}>
		<ul class="times">
			{#each g.items as t, i (t.key)}
				{@const s = cookSourceOf(t)}
				{@const range = ranges.get(cookRangeKey(t))}
				{#if range && g.items.findIndex((x) => cookRangeKey(x) === cookRangeKey(t)) === i}
					<li class="range"><p class="food"><span class="icon" aria-hidden="true">{t.icon}</span> {t.food}{#if !appliance} <span class="small">· {applianceLabel(t.appliance)}</span>{/if}</p>
						<p class="fig">{range.text} <span class="est">estimate</span></p>
						<p class="small">The lowest and highest of the {range.sources} sources below. Each keeps its own line and source.</p></li>
				{/if}
				{@const safe = guide(t.safeTempKey)}
				<li>
					<p class="food"><span class="icon" aria-hidden="true">{t.icon}</span> {t.food}{#if !appliance} <span class="small">· {applianceLabel(t.appliance)}</span>{/if}</p>
					{#if t.amount}<p class="small">{t.amount}</p>{/if}
					<p class="fig">{t.setting} · {t.time} <span class="est">estimate</span></p>
					{#if t.note}<p class="small">{t.note}</p>{/if}
					{#if safe}<p class="safe">Safe: {safe.centre}{safe.rest ? ` · ${safe.rest}` : ''}</p>{/if}
					<p class="src">Source: <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> · {s.pageDate} · checked {s.readOn}</p>
				</li>
			{/each}
		</ul>
	</Fold>
{:else}
	<p class="small">No cooking time for “{query}”{appliance ? ` in the ${applianceLabel(appliance).toLowerCase()}` : ''}. Nothing is shown rather than a guess: check the packet or the appliance’s own guide.</p>
{/each}

<Fold key="food-cook-safe-temps" title="Safe temperatures in the centre" note="// Australian food-safety bodies" level="h3" open={false}>
	{#if safeTemps.length}
		<CookingGuides guides={safeTemps} />
	{:else}
		<p class="small">Nothing for “{query}” in the safe-temperature library.</p>
	{/if}
	<p class="small">Temperatures are for the centre of the thickest part, measured with a food thermometer.</p>
</Fold>

<style>
	.apps { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.5rem; }
	.apps button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.6rem; min-height: 2.25rem; background: none; border: 1px solid var(--line); color: var(--text); border-radius: var(--radius); cursor: pointer; }
	.apps button.on { border-color: var(--accent); color: var(--accent-text); }
	.search { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; }
	.search input { flex: 1; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.times { list-style: none; padding: 0; margin: 0; }
	.times li { padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.times p { margin: 0.1rem 0; }
	.food { font-weight: 600; }
	.times li.range { border-bottom: none; padding-bottom: 0; }
	.icon { margin-right: 0.2rem; }
	.fig { font-family: var(--font-mono); }
	.est { font-family: inherit; font-size: 0.7rem; color: var(--muted); border: 1px solid var(--line); padding: 0 0.3rem; border-radius: var(--radius); }
	.safe { color: var(--accent-text); font-size: 0.85rem; }
	.src { font-size: 0.72rem; color: var(--muted); }
	.src a { color: inherit; }
	.small { font-size: 0.85rem; color: var(--muted); }
</style>
