<script lang="ts">
	// Batch Z-2: one switch for "which of these" (Today | Tomorrow on the day planner; the
	// columns of the week board on a phone). The chosen one is lit, never filled. An option with
	// an address is a link (it opens that address); one without is a button that tells the screen.
	interface Option {
		/** What it stands for; `current` is compared with this. */
		value: string;
		label: string;
		/** A quiet number after the label (how many are in it). */
		count?: number | null;
		href?: string;
	}
	interface Props {
		/** What the switch chooses, for a screen reader ("Which day"). */
		label: string;
		options: Option[];
		current: string;
		onpick?: (value: string) => void;
		/** Fills the width, each option the same size (a phone's column switch). */
		wide?: boolean;
	}
	let { label, options, current, onpick, wide = false }: Props = $props();
</script>

<div class="seg" class:wide role="group" aria-label={label}>
	{#each options as o (o.value)}
		{#if o.href}
			<a class="opt" href={o.href} aria-current={current === o.value ? 'page' : undefined}>{o.label}{#if o.count !== undefined && o.count !== null}<span class="n">{o.count}</span>{/if}</a>
		{:else}
			<button type="button" class="opt" aria-pressed={current === o.value} onclick={() => onpick?.(o.value)}>{o.label}{#if o.count !== undefined && o.count !== null}<span class="n">{o.count}</span>{/if}</button>
		{/if}
	{/each}
</div>

<style>
	.seg { display: inline-flex; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); overflow: hidden; }
	.seg.wide { display: flex; }
	/* A link here is exactly as tall as a button: both count their border inside their height. */
	.opt { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; box-sizing: border-box; min-height: var(--ctl); padding: 0 0.8rem; border: 0; border-left: 1px solid var(--line); border-radius: 0; background: none; color: var(--muted); font: inherit; font-size: var(--t-body); font-weight: 600; text-decoration: none; white-space: nowrap; cursor: pointer; }
	.wide .opt { flex: 1; padding: 0 0.3rem; }
	.opt:first-child { border-left: 0; }
	.opt:hover { color: var(--text); }
	.opt:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
	/* Chosen: lit, with the accent as a line along its foot. */
	.opt[aria-current='page'], .opt[aria-pressed='true'] { background: var(--pick-bg); color: var(--pick-ink); font-weight: 800; box-shadow: inset 0 -2px 0 var(--pick-line); }
	.n { font-family: var(--font-fig); font-size: var(--t-small); font-variant-numeric: tabular-nums; color: var(--muted); }
</style>
