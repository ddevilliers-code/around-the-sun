<script lang="ts">
	// Batch X-1: a thin bar, spent against a limit, in the colour of how it is going. Past the
	// limit, a marker shows where the limit was. The small pointer is where an even pace would be
	// today. Decoration only: the two figures are always written beside it.
	import type { Status } from '#lib/money-month.ts';

	interface Props {
		spent: number;
		limit: number;
		status: Status;
		/** Where an even pace would be today, in cents (Everyday only). */
		pointer?: number | null;
		size?: 'big' | 'mid' | 'small';
	}
	let { spent, limit, status, pointer = null, size = 'mid' }: Props = $props();

	const scale = $derived(Math.max(limit, spent, 1));
	const pct = (v: number) => Math.round((v / scale) * 1000) / 10;
	const within = $derived(Math.min(spent, limit));
	const extra = $derived(Math.max(0, spent - limit));
</script>

{#if limit > 0}
	<div class="bar {size} {status}" aria-hidden="true">
		{#if within > 0}<span class="fill" style:width="{pct(within)}%"></span>{/if}
		{#if extra > 0}
			<span class="fill" style:left="calc({pct(limit)}% + 3px)" style:width="calc({pct(extra)}% - 3px)"></span>
			<span class="limit" style:left="{pct(limit)}%"></span>
		{/if}
		{#if pointer !== null}<span class="pointer" style:left="calc({pct(Math.min(pointer, scale))}% - 5px)"></span>{/if}
	</div>
{/if}

<style>
	.bar { position: relative; height: 10px; background: color-mix(in srgb, var(--muted) 22%, var(--panel)); border-radius: 2px; }
	.bar.big { height: 12px; }
	.bar.small { height: 6px; }
	.fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px; background: var(--muted); }
	.ok .fill { background: var(--ok); }
	.warn .fill { background: var(--warn); }
	.over .fill { background: var(--over); }
	.limit { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--text); }
	.pointer { position: absolute; top: -8px; width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid var(--text); }
</style>
