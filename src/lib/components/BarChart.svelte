<script lang="ts">
	// Batch W-1 (Dave, 22 Dec 2026): a plain bar graph, drawn by the app itself (no add-on).
	// Every figure is also written out in words beside its bar, so it reads without colour
	// and on a screen reader; the bars are decoration on top of that list.
	interface Row {
		label: string;
		value: number;
		/** A second bar for the same row (e.g. money out beside money in). */
		second?: number;
		/** A marker line on the bar (e.g. the budget). */
		mark?: number;
		/** Extra words after the figures (e.g. "over by $20"). */
		note?: string;
		/** The note is a problem (shown in the warning colour, with its words). */
		hot?: boolean;
	}
	interface Props {
		/** What the graph shows, for screen readers. */
		label: string;
		rows: Row[];
		format: (cents: number) => string;
		/** Names of the two bars when rows have a second one. */
		names?: [string, string];
		/** Name of the marker when rows have one. */
		markName?: string;
		empty?: string;
	}
	let { label, rows, format, names, markName = '', empty = 'Nothing to show yet.' }: Props = $props();

	const max = $derived(Math.max(1, ...rows.flatMap((r) => [r.value, r.second ?? 0, r.mark ?? 0])));
	/** A bar's length as a share of the longest; anything above zero stays visible. */
	const pct = (n: number) => (n <= 0 ? 0 : Math.max(0.8, Math.min(100, (n / max) * 100)));
	const words = (r: Row) =>
		[names ? `${names[0]} ${format(r.value)}` : format(r.value), names && r.second !== undefined ? `${names[1]} ${format(r.second)}` : '', r.mark !== undefined && markName ? `${markName} ${format(r.mark)}` : ''].filter(Boolean).join(' · ');
</script>

{#if rows.length}
	{#if names}
		<p class="legend" aria-hidden="true"><span class="key a"></span>{names[0]}<span class="key b"></span>{names[1]}</p>
	{:else if markName && rows.some((r) => r.mark !== undefined)}
		<p class="legend" aria-hidden="true"><span class="key a"></span>Actual<span class="key m"></span>{markName}</p>
	{/if}
	<ul class="chart" aria-label={label}>
		{#each rows as r (r.label)}
			<li title="{r.label}: {words(r)}{r.note ? ` · ${r.note}` : ''}">
				<span class="name">{r.label}</span>
				<span class="figs">{words(r)}{#if r.note}<span class="note" class:hot={r.hot}> · {r.note}</span>{/if}</span>
				<svg class="bars" class:two={r.second !== undefined} aria-hidden="true" focusable="false">
					<rect class="a" x="0" y="0" width="{pct(r.value)}%" height={r.second !== undefined ? 8 : 10} rx="3" />
					{#if r.second !== undefined}<rect class="b" x="0" y="10" width="{pct(r.second)}%" height="8" rx="3" />{/if}
					{#if r.mark !== undefined && r.mark > 0}<line class="m" x1="{pct(r.mark)}%" x2="{pct(r.mark)}%" y1="0" y2="100%" />{/if}
				</svg>
			</li>
		{/each}
	</ul>
{:else}
	<p class="none">{empty}</p>
{/if}

<style>
	.chart { list-style: none; margin: 0; padding: 0; }
	li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.1rem 0.75rem; padding: 0.4rem 0; border-bottom: 1px solid var(--line); align-items: baseline; }
	li:last-child { border-bottom: none; }
	.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.figs { font-size: 0.85rem; color: var(--muted); font-variant-numeric: tabular-nums; text-align: right; }
	.note.hot { color: var(--hot-text); }
	.bars { grid-column: 1 / -1; width: 100%; height: 10px; overflow: visible; }
	.bars.two { height: 18px; }
	.a { fill: var(--accent); }
	.b { fill: var(--muted); }
	.m { stroke: var(--text); stroke-width: 2; }
	.legend { display: flex; align-items: center; gap: 0.35rem; font-size: 0.8rem; color: var(--muted); margin: 0 0 0.3rem; }
	.key { display: inline-block; width: 0.8rem; height: 0.5rem; border-radius: 2px; }
	.key.a { background: var(--accent); }
	.key.b { background: var(--muted); margin-left: 0.6rem; }
	.key.m { width: 2px; height: 0.9rem; border-radius: 0; background: var(--text); margin-left: 0.6rem; }
	.none { font-size: 0.85rem; color: var(--muted); }
	@media (max-width: 420px) {
		li { grid-template-columns: minmax(0, 1fr); }
		.figs { text-align: left; }
	}
</style>
