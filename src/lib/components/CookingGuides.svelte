<script lang="ts">
	// Safe cooking temperatures (batch M-0): each line shows its source and date.
	import { sourceOf, type CookingGuide } from '#lib/cooking.ts';

	let { guides }: { guides: readonly CookingGuide[] } = $props();
</script>

<ul class="guides">
	{#each guides as g (g.key)}
		{@const s = sourceOf(g)}
		<li>
			<p class="food">{g.food}</p>
			<p class="centre" class:must={g.mustReach}>{g.centre}{g.rest ? ` · ${g.rest}` : ''}</p>
			{#if g.note}<p class="small">{g.note}</p>{/if}
			<p class="small">Source: <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> · {s.pageDate} · checked {s.readOn}</p>
		</li>
	{/each}
</ul>

<style>
	.guides { list-style: none; padding: 0; margin: 0; }
	.guides li { padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.guides p { margin: 0.1rem 0; }
	.food { font-weight: 600; }
	.centre { font-family: var(--font-mono); }
	.centre.must { color: var(--accent-text); }
	.small { font-size: var(--t-body); color: var(--muted); }
	.small a { color: inherit; }
</style>
