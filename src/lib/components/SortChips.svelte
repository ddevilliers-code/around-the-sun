<script lang="ts">
	// The two quick questions for an unsorted item: category and rank, as tap-buttons.
	// The AI's guess (if any) starts selected. Used inside a <form>.
	import { RANKS } from '#lib/ranking.ts';

	interface Props {
		/** Makes the radio groups unique when several items are on one page. */
		key: string;
		categories: { id: string; name: string }[];
		suggestion?: { category_id: string | null; rank: string | null } | null;
		compact?: boolean;
	}
	let { key, categories, suggestion = null, compact = false }: Props = $props();
</script>

<fieldset class:compact>
	<legend>Category</legend>
	<div class="chips">
		{#each categories as c (c.id)}
			<label class="chip">
				<input type="radio" name="category_id" value={c.id} checked={c.id === suggestion?.category_id} required id="{key}-c-{c.id}" />
				<span>{c.name}</span>
			</label>
		{/each}
	</div>
</fieldset>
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
	legend { font-size: 0.8rem; color: #4a5468; padding: 0; margin-bottom: 0.2rem; }
	.chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
	.chip input { position: absolute; opacity: 0; width: 0; height: 0; }
	.chip span {
		display: inline-block; font-size: 0.85rem; padding: 0.3rem 0.6rem; border-radius: 1rem;
		border: 1px solid #c9c2b6; cursor: pointer; user-select: none;
	}
	.compact .chip span { font-size: 0.75rem; padding: 0.2rem 0.45rem; }
	.chip input:checked + span { background: #1f2a44; color: #fbf8f3; border-color: #1f2a44; }
	.chip input:focus-visible + span { outline: 2px solid #2f6b3a; outline-offset: 1px; }
</style>
