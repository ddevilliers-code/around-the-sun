<script lang="ts">
	// Batch O-2: the sheet a picker opens in on a phone. It slides up from the bottom with the
	// scroll wheel inside and a Done button. A tap outside, Done or Escape closes it. The
	// choice is already made as you scroll, so closing never loses anything.
	import type { Snippet } from 'svelte';

	let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />
<button type="button" class="backdrop" aria-label="Close" onclick={onclose}></button>
<div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
	<p class="title">{title}</p>
	<div class="body">{@render children()}</div>
	<button type="button" class="done" onclick={onclose}>Done</button>
</div>

<style>
	.backdrop { position: fixed; inset: 0; z-index: 8; border: none; padding: 0; background: var(--backdrop, rgba(0, 0, 0, 0.5)); cursor: default; }
	.sheet {
		position: fixed; left: 50%; bottom: 0; z-index: 9; transform: translateX(-50%);
		width: min(26rem, 100%); box-sizing: border-box; padding: 1rem 1rem max(1rem, env(safe-area-inset-bottom));
		display: grid; gap: 0.8rem; justify-items: center;
		background: var(--bg); border: 1px solid var(--line); border-bottom: none; border-radius: var(--radius) var(--radius) 0 0;
		animation: rise 0.18s ease-out;
	}
	@keyframes rise {
		from { transform: translate(-50%, 1.5rem); opacity: 0; }
		to { transform: translate(-50%, 0); opacity: 1; }
	}
	@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
	.title { margin: 0; justify-self: start; font-size: var(--t-small); font-weight: 600; color: var(--muted); }
	.body { display: flex; justify-content: center; width: 100%; }
	.done {
		width: 100%; min-height: var(--ctl-lg); border: none; border-radius: var(--radius); cursor: pointer;
		background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700;
		box-shadow: 0 0 var(--lit) -2px var(--accent);
	}
</style>
