<script lang="ts">
	// Batch Z-2: one number at a glance (Today's four, the week board's four). A small capital
	// label, the figure in the number typeface, an optional bar or row of blocks beside it, and
	// one quiet line saying where the number comes from. With `href` the whole tile is a link to
	// the place the number is about. The bar and blocks only repeat what the words say.
	interface Props {
		label: string;
		value: string;
		/** Words after the figure ("of 8 done"). */
		unit?: string;
		/** Where it comes from, or what's next. */
		note?: string;
		/** 0 to 100: a bar beside the figure. */
		bar?: number | null;
		/** Filled blocks beside the figure: how many of how many. */
		blocks?: { on: number; of: number } | null;
		href?: string;
		/** Takes two columns where there's room (the week's hours). */
		wide?: boolean;
		/** Needs a look: the figure takes the warm colour (and the words say why). */
		low?: boolean;
		/** Left off a phone's first screen (it has room for three). */
		extra?: boolean;
	}
	let { label, value, unit = '', note = '', bar = null, blocks = null, href, wide = false, low = false, extra = false }: Props = $props();
	const MAX_BLOCKS = 8; // more than this is a bar's job
	const asBlocks = $derived(!!blocks && blocks.of > 0 && blocks.of <= MAX_BLOCKS);
	// A bar for a share you gave, or for more blocks than fit.
	const share = $derived(bar !== null ? bar : blocks && blocks.of > MAX_BLOCKS ? (blocks.on / blocks.of) * 100 : null);
	const width = $derived(share === null ? 0 : Math.max(0, Math.min(100, Math.round(share))));
</script>

<svelte:element this={href ? 'a' : 'div'} class="tile" class:wide class:low class:extra {href}>
	<span class="ui-label">{label}</span>
	<span class="v">
		<span class="ui-fig fig">{value}</span>{#if unit}<span class="unit">{unit}</span>{/if}
		{#if share !== null}<span class="bar" aria-hidden="true"><i style="width: {width}%"></i></span>{/if}
		{#if asBlocks && blocks}
			<span class="sq" aria-hidden="true">{#each { length: blocks.of } as _, i (i)}<i class:on={i < blocks.on}></i>{/each}</span>
		{/if}
	</span>
	{#if note}<span class="ui-note note">{note}</span>{/if}
</svelte:element>

<style>
	.tile { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; box-sizing: border-box; padding: 0.5rem 0.9rem 0.55rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); text-decoration: none; }
	a.tile:hover { border-color: var(--muted); }
	a.tile:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	/* A long figure on a narrow tile: its unit (and its bar) drop under it; they never run over the edge. */
	.v { display: flex; flex-wrap: wrap; align-items: center; gap: 0 0.6rem; min-width: 0; }
	.fig { font-size: var(--t-fig); font-weight: 600; white-space: nowrap; }
	.unit { font-size: var(--t-small); color: var(--muted); white-space: nowrap; }
	.low .fig { color: var(--hot-text); }
	.tile.low { border-color: var(--hot); }
	.low .bar i { background: var(--hot); }
	/* The note says where a number comes from and whether it is an estimate, so it wraps on a
	   narrow tile; it is never cut short. */
	.note { overflow-wrap: anywhere; }
	.bar { flex: 1; min-width: 2rem; height: 5px; background: var(--track); }
	.bar i { display: block; height: 100%; background: var(--accent); }
	.sq { display: flex; gap: 3px; }
	.sq i { width: 0.7rem; height: 0.7rem; box-sizing: border-box; border: 1px solid var(--line); }
	.sq i.on { background: var(--accent); border-color: var(--accent); box-shadow: 0 0 var(--lit) -2px var(--accent); }
	@media (max-width: 599px) {
		.tile { padding: 0.4rem 0.6rem 0.45rem; }
		.fig { font-size: var(--t-head); }
		.note, .bar, .sq, .unit { display: none; }
		/* A label that takes two lines doesn't push its number out of line with the others. */
		.v { margin-top: auto; }
	}
</style>
