<script lang="ts">
	// Batch Z-2: a task's rank as an edge down the left of its row or card. Its height says the
	// rank as well as its colour, so it never relies on colour alone: full = time-sensitive,
	// two thirds = important, one third = less important, a thin dashed line = not ranked yet.
	// It says the rank in words to a screen reader, and when you point at it.
	// The row or card it sits in must be `position: relative`.
	import { rankLabel } from '#lib/ranking.ts';

	let { rank }: { rank: string | null } = $props();
	const said = $derived(`Rank: ${rankLabel(rank)}`);
</script>

<span class="edge rank-{rank ?? 'none'}" role="img" aria-label={said} title={said}></span>

<style>
	.edge { position: absolute; left: 0; top: 50%; width: 3px; transform: translateY(-50%); background: currentColor; }
	.rank-time_sensitive { height: calc(100% - 0.8rem); }
	.rank-important { height: calc(66% - 0.5rem); }
	.rank-less_important { height: calc(33% - 0.25rem); }
	.rank-none { height: calc(100% - 0.8rem); width: 0; background: none; border-left: 1px dashed var(--muted); }
</style>
