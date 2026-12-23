<script lang="ts">
	// Batch X-1: every colour in Money comes with its own shape (a tick, an outlined triangle, a
	// filled triangle), so the colour is never the only signal.
	import type { Status } from '#lib/money-month.ts';

	let { status, size = 14 }: { status: Status; size?: number } = $props();
</script>

{#if status !== 'none'}
	<svg class={status} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
		{#if status === 'ok'}
			<path d="M4 12l5 5L20 6" />
		{:else if status === 'warn'}
			<path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4" /><path d="M12 17.4v.4" />
		{:else}
			<path d="M12 3 2 20h20L12 3z" fill="currentColor" /><path class="cut" d="M12 10v4" /><path class="cut" d="M12 17.4v.4" />
		{/if}
	</svg>
{/if}

<style>
	svg { flex: none; }
	.ok { color: var(--ok); }
	.warn { color: var(--warn); }
	.over { color: var(--over); }
	.cut { stroke: var(--panel); }
</style>
