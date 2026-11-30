<script lang="ts">
	// The two quick questions for an unsorted item: category and rank, as tap-buttons.
	// The AI's guess (if any) starts selected. Used inside a <form>.
	// Category uses the shared picker (search + most used); rank stays as three chips.
	import { RANKS } from '#lib/ranking.ts';
	import type { Category } from '#lib/categories.ts';
	import CategoryPicker from './CategoryPicker.svelte';

	interface Props {
		/** Makes the radio groups unique when several items are on one page. */
		key: string;
		categories: Category[];
		/** Your tasks' categories, for the most-used quick buttons. */
		used?: { category_id: string | null }[];
		suggestion?: { category_id: string | null; rank: string | null } | null;
		compact?: boolean;
	}
	let { key, categories, used = [], suggestion = null, compact = false }: Props = $props();
</script>

<CategoryPicker {key} {categories} {used} selected={suggestion?.category_id ?? null} required />
<fieldset class:compact>
	<legend>Rank</legend>
	<div class="chips">
		{#each RANKS as r (r.value)}
			<label class="chip">
				<input type="radio" name="rank" value={r.value} checked={r.value === suggestion?.rank} required id="{key}-r-{r.value}" />
				<span>{r.label}</span>
			</label>
		{/each}
	</div>
</fieldset>

<style>
	fieldset { border: none; padding: 0; margin: 0 0 0.4rem; }
	legend { font-size: 0.8rem; color: var(--muted); padding: 0; margin-bottom: 0.2rem; }
	.chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
	.chip input { position: absolute; opacity: 0; width: 0; height: 0; }
	.chip span {
		display: inline-block; font-size: 0.85rem; padding: 0.3rem 0.6rem; border-radius: var(--radius);
		border: 1px solid var(--line); cursor: pointer; user-select: none;
	}
	.compact .chip span { font-size: 0.75rem; padding: 0.2rem 0.45rem; }
	.chip input:checked + span { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.chip input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 1px; }
</style>
