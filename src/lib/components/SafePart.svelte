<script lang="ts">
	// One part of a screen that can fail on its own (batch L-0, HANDOFF §14): if it can't be
	// drawn, only this part shows a calm line with Try again, and the rest keeps working.
	// Used around each screen (app layout) and each foldable section (Fold).
	import type { Snippet } from 'svelte';

	interface Props {
		/** What this part is, for the message (e.g. "Food"). Empty: "this part". */
		what?: string;
		children: Snippet;
	}
	let { what = '', children }: Props = $props();

	function logged(error: unknown) {
		// For the browser's console only; nothing leaves the device.
		console.error('A part of the screen failed to draw:', error);
	}
</script>

<svelte:boundary onerror={logged}>
	{@render children()}
	{#snippet failed(_error, reset)}
		<div class="part-problem" role="status">
			<span>Couldn’t show {what || 'this part'}. Nothing is lost.</span>
			<button type="button" onclick={reset}>Try again</button>
		</div>
	{/snippet}
</svelte:boundary>

<style>
	.part-problem {
		display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem;
		border: 1px solid var(--line); border-radius: var(--radius); padding: 0.6rem 0.8rem; margin: 0.5rem 0;
		color: var(--muted); font-size: var(--t-body);
	}
	button {
		font: inherit; font-size: var(--t-body); padding: 0.35rem 0.8rem; border-radius: var(--radius);
		border: 1px solid var(--line); background: none; color: var(--text); cursor: pointer;
	}
</style>
