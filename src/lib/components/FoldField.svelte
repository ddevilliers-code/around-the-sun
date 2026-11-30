<script lang="ts">
	// One folded field in an edit box (batch D-1): a tidy line "Label · value ▸".
	// Tap it to open the wheel or control underneath; tap again to close.
	// The control stays in the page while closed (just hidden), so its value is still saved.
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		/** The current value in words, e.g. "1 h 30" or "Doesn't repeat". */
		summary: string;
		open?: boolean;
		children: Snippet;
	}
	let { label, summary, open = false, children }: Props = $props();
	// svelte-ignore state_referenced_locally
	let isOpen = $state(open);
</script>

<div class="fold-field">
	<button type="button" class="line" aria-expanded={isOpen} onclick={() => (isOpen = !isOpen)}>
		<span class="label">{label}</span>
		<span class="value">{summary}</span>
		<span class="arrow" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
	</button>
	<div class="body" hidden={!isOpen}>{@render children()}</div>
</div>

<style>
	.fold-field { display: grid; gap: 0.3rem; min-width: 0; }
	.line {
		display: flex; align-items: baseline; gap: 0.5rem; width: 100%; padding: 0.35rem 0.5rem; text-align: left;
		font: inherit; font-size: 0.85rem; color: var(--text); background: none; cursor: pointer;
		border: 1px solid var(--line); border-radius: var(--radius);
	}
	.line[aria-expanded='true'] { border-color: var(--accent); }
	.label { color: var(--muted); font-size: 0.8rem; }
	.value { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.arrow { color: var(--muted); }
	.body { padding-left: 0.2rem; }
</style>
