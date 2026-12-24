<script lang="ts">
	// One labelled field in an edit box. Until batch O-2 this folded a scroll wheel away
	// ("Label · value ▸"); pickers are now small by themselves (a drop-down on a PC, a
	// tap-to-open field on a phone), so this is just the label with the control beside it.
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		/** No longer shown (the control shows its own value); kept so callers don't change. */
		summary?: string;
		open?: boolean;
		children: Snippet;
	}
	let { label, children }: Props = $props();
</script>

<div class="fold-field">
	<span class="label">{label}</span>
	<div class="body">{@render children()}</div>
</div>

<style>
	.fold-field { display: grid; gap: 0.25rem; min-width: 0; }
	.label { color: var(--muted); font-size: var(--t-small); }
	.body { min-width: 0; }
</style>
