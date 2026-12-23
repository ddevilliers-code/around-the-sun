<script lang="ts">
	// Batch X-1: a small outlined label for how something is going. The outline and the icon
	// carry the colour; the words stay in the text colour, so they read on any background.
	import type { Status } from '#lib/money-month.ts';
	import StatusIcon from './StatusIcon.svelte';

	let { status, text }: { status: Status; text: string } = $props();
</script>

{#if status === 'none'}
	<span class="plain">{text}</span>
{:else}
	<span class="tag {status}"><StatusIcon {status} />{text}</span>
{/if}

<style>
	.tag { display: inline-flex; align-items: center; gap: 0.3rem; border: 1px solid var(--line); border-radius: 3px; padding: 0.1rem 0.45rem; font-size: 0.75rem; font-weight: 700; color: var(--text); white-space: nowrap; }
	.tag.ok { border-color: var(--ok); }
	.tag.warn { border-color: var(--warn); }
	.tag.over { border-color: var(--over); }
	.plain { font-size: 0.78rem; color: var(--muted); white-space: nowrap; }
</style>
