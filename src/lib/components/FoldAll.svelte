<script lang="ts">
	// One quiet pair of buttons for screens with folds (batch N-1).
	import { foldAll, setAllFolds } from '#lib/fold-all.svelte.ts';
</script>

{#if foldAll.folds >= 3}
	<div class="fold-all" role="group" aria-label="All sections">
		<button type="button" class="link" onclick={() => setAllFolds(false)}>Collapse all</button>
		<span aria-hidden="true">·</span>
		<button type="button" class="link" onclick={() => setAllFolds(true)}>Expand all</button>
	</div>
{/if}

<style>
	.fold-all { max-width: 52rem; margin: 0 auto; padding: 0 1.25rem 0.25rem; display: flex; gap: 0.5rem; justify-content: flex-end; font-size: 0.85rem; color: var(--muted); }
	.fold-all button { background: none; border: none; color: inherit; cursor: pointer; padding: 0.35rem 0.25rem; min-height: 2rem; font: inherit; text-decoration: underline; }
</style>
