<script lang="ts">
	// Pick a category (batch A): a search box, your most-used categories as quick
	// buttons, then the rest. Used inside a <form>; the choice is sent as
	// "category_id". With autoSubmit, tapping one saves straight away.
	import { favouriteCategories, pickable, searchCategories, type Category } from '#lib/categories.ts';

	interface Props {
		/** Makes the radio buttons unique when several pickers are on one page. */
		key: string;
		categories: Category[];
		/** Your tasks' categories, for the most-used quick buttons. */
		used?: { category_id: string | null }[];
		/** Already chosen, or the AI's guess (shown highlighted). */
		selected?: string | null;
		guess?: string | null;
		autoSubmit?: boolean;
		required?: boolean;
	}
	let { key, categories, used = [], selected = null, guess = null, autoSubmit = false, required = false }: Props = $props();

	let q = $state('');
	const list = $derived(pickable(categories, selected));
	const favs = $derived(favouriteCategories(list, used));
	const favIds = $derived(new Set(favs.map((c) => c.id)));
	const found = $derived(searchCategories(list, q));
	const rest = $derived(list.filter((c) => !favIds.has(c.id)));
	const preset = $derived(selected ?? guess);

	// Saves on any tap, including the choice that's already highlighted (a radio that's
	// already selected sends no "change", so we listen for the tap itself; ADD-LATER 27).
	const pick = (e: Event) => {
		if (autoSubmit) (e.currentTarget as HTMLInputElement).form?.requestSubmit();
	};
</script>

{#snippet chip(c: Category)}
	<label class="chip" class:guess={!selected && c.id === guess}>
		<input type="radio" name="category_id" value={c.id} checked={c.id === preset} {required} id="{key}-c-{c.id}" onclick={pick} />
		<span>{c.name}</span>
	</label>
{/snippet}

<fieldset class="picker">
	<legend>Category</legend>
	<input class="search" type="search" placeholder="Search categories…" bind:value={q} aria-label="Search categories" />
	{#if q.trim()}
		<div class="chips">
			{#each found as c (c.id)}{@render chip(c)}{:else}<span class="none">No match.</span>{/each}
		</div>
	{:else}
		{#if favs.length}
			<span class="sub">Most used</span>
			<div class="chips">{#each favs as c (c.id)}{@render chip(c)}{/each}</div>
			<span class="sub">All</span>
		{/if}
		<div class="chips all">{#each rest as c (c.id)}{@render chip(c)}{/each}</div>
	{/if}
</fieldset>

<style>
	.picker { border: none; padding: 0; margin: 0 0 0.4rem; display: grid; gap: 0.3rem; min-width: 0; }
	legend { font-size: 0.8rem; color: var(--muted); padding: 0; margin-bottom: 0.2rem; }
	.search { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); color: var(--text); background: none; min-width: 0; }
	.sub { font-size: 0.7rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
	.chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
	.chips.all { max-height: 9.5rem; overflow-y: auto; }
	.chip { position: relative; }
	.chip input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
	.chip span { display: inline-block; font-size: 0.85rem; padding: 0.25rem 0.55rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.chip.guess span { border-color: var(--hot-text); color: var(--hot-text); }
	.chip input:checked + span { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.chip input:focus-visible + span { outline: 2px solid var(--accent); }
	.none { font-size: 0.85rem; color: var(--muted); }
</style>
