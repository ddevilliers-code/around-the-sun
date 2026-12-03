<script lang="ts">
	// A section that can be folded away (batch B). Tap the heading to fold or unfold it.
	// Remembered on this device only (not saved anywhere else).
	import { onMount, type Snippet } from 'svelte';

	interface Props {
		/** Unique name, used to remember the choice. */
		key: string;
		title: string;
		/** Small extra text beside the heading (e.g. "// awaiting you"). */
		note?: string;
		/** Open the first time (before anything is remembered). */
		open?: boolean;
		/** Things on the heading line that aren't part of the toggle (e.g. a link). */
		aside?: Snippet;
		children: Snippet;
	}
	let { key, title, note = '', open = true, aside, children }: Props = $props();

	// svelte-ignore state_referenced_locally
	let isOpen = $state(open);
	const storeKey = $derived(`ats-fold-${key}`);
	onMount(() => {
		try {
			const saved = localStorage.getItem(storeKey);
			if (saved === 'open') isOpen = true;
			else if (saved === 'closed') isOpen = false;
		} catch {
			// storage unavailable: use the default
		}
	});
	function toggle() {
		isOpen = !isOpen;
		try {
			localStorage.setItem(storeKey, isOpen ? 'open' : 'closed');
		} catch {
			// storage unavailable: still folds for now
		}
	}
</script>

<section class="fold">
	<div class="head">
		<h2>
			<button type="button" onclick={toggle} aria-expanded={isOpen}>
				<span class="arrow" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>{title}{#if note}<span class="note">{note}</span>{/if}
			</button>
		</h2>
		{#if aside}{@render aside()}{/if}
	</div>
	{#if isOpen}{@render children()}{/if}
</section>

<style>
	.fold { margin-top: 1.25rem; }
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; }
	h2 { margin: 0 0 0.4rem; }
	h2 button { font: inherit; color: inherit; background: none; border: none; padding: 0; cursor: pointer; text-align: left; text-transform: inherit; letter-spacing: inherit; min-height: 2rem; }
	.arrow { display: inline-block; width: 1.1em; color: var(--muted); }
	.note { margin-left: 0.4rem; color: var(--muted); font-weight: 400; }
</style>
