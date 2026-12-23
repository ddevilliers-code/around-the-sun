<script lang="ts">
	// "Pace" (batch X-1): everyday spending day by day against an even pace to the everyday
	// limit. Bills and now-and-then costs are left out, so rent day doesn't look like a blow-out.
	// The line takes the colour of how Everyday is going; the same thing is said in words below.
	import { monthWords, paceNote, wholeDollars, type DashSide } from '#lib/money-dash.ts';
	import StatusIcon from './StatusIcon.svelte';

	let { s, today }: { s: DashSide; today: string } = $props();
	const fmt = wholeDollars;

	// The drawing is as wide as the space it is given (300 to 520), so labels stay readable on a phone.
	let wide = $state(520);
	const W = $derived(Math.min(520, Math.max(300, Math.round(wide))));
	const H = 214;
	const PL = 52;
	const PR = 86;
	const PT = 14;
	const PB = 26;

	const clock = $derived(s.month.clock);
	const status = $derived(s.month.boxes.find((b) => b.id === 'everyday')?.status ?? 'none');
	const when = $derived(monthWords(clock, today));
	const g = $derived.by(() => {
		const pts = s.pace.points;
		const days = pts.length;
		const limit = s.pace.limit;
		const shown = pts.filter((p): p is { day: number; spent: number; even: number } => p.spent !== null);
		const last = shown.length ? shown[shown.length - 1] : null;
		const top = Math.max(limit, last?.spent ?? 0, 1) * 1.14;
		const step = (W - PL - PR) / Math.max(days - 1, 1);
		const x = (d: number) => PL + (d - 1) * step;
		const y = (v: number) => H - PB - (v / top) * (H - PT - PB);
		const over = !!last && last.spent > limit;
		return {
			limit,
			last,
			over,
			grid: [0, limit / 2, limit].map((v) => ({ y: y(v), label: fmt(Math.round(v)) })),
			ticks: [...new Set([1, 8, 15, 22, days])].filter((d) => d <= days).map((d) => ({ x: x(d), d })),
			even: { x1: x(1), y1: y(limit / Math.max(days, 1)), x2: x(days), y2: y(limit) },
			line: shown.map((p) => `${x(p.day).toFixed(1)},${y(p.spent).toFixed(1)}`).join(' '),
			mark: last ? { x: x(last.day), y: y(last.spent) } : null,
			cols: shown.map((p) => ({ x: x(p.day) - step / 2, w: step, text: `Day ${p.day}: ${fmt(p.spent)} spent so far; an even pace is ${fmt(p.even)}` }))
		};
	});
</script>

{#if g.limit > 0 && clock.day > 0}
	<div class="plot" bind:clientWidth={wide}>
	<svg viewBox="0 0 {W} {H}" role="img" aria-label="{s.label} everyday spending {when}: {g.last ? `${fmt(g.last.spent)} by day ${g.last.day}; an even pace would be ${fmt(g.last.even)}` : 'nothing yet'}; the limit is {fmt(g.limit)}">
		{#each g.grid as l (l.y)}
			<line class="grid" x1={PL} x2={W - PR} y1={l.y} y2={l.y} />
			<text class="fig axis" x={PL - 8} y={l.y + 4} text-anchor="end">{l.label}</text>
		{/each}
		{#each g.ticks as t (t.d)}
			<text class="fig axis" x={t.x} y={H - 6} text-anchor="middle">{t.d}</text>
		{/each}
		<line class="even" x1={g.even.x1} y1={g.even.y1} x2={g.even.x2} y2={g.even.y2} />
		<text class="lbl" x={g.even.x2 + 8} y={g.even.y2 + (g.over ? 14 : 4)}>Even pace</text>
		{#if g.line}<polyline class="pace {status}" points={g.line} />{/if}
		{#if g.mark && g.last}
			<rect class="nowpt {status}" x={g.mark.x - 4.5} y={g.mark.y - 4.5} width="9" height="9" />
			<text class="fig now" x={g.mark.x + 10} y={g.mark.y + (g.over ? -2 : 16)}>{fmt(g.last.spent)}</text>
			<text class="lbl" x={g.mark.x + 10} y={g.mark.y + (g.over ? 12 : 30)}>{clock.finished ? 'at the end' : 'today'}</text>
		{/if}
		{#each g.cols as c (c.x)}
			<rect class="col" x={c.x} y={PT} width={c.w} height={H - PT - PB}><title>{c.text}</title></rect>
		{/each}
	</svg>
	</div>
{/if}
<p class="say"><StatusIcon {status} /><span>{paceNote(s.pace, clock, fmt)}</span></p>
<p class="mnote">Everyday spending only, day by day, from your sorted transactions. Bills are left out, so rent day doesn’t look like a blow-out.</p>

<style>
	.plot { max-width: 520px; }
	svg { width: 100%; height: auto; display: block; }
	.grid { stroke: var(--line); stroke-width: 1; }
	.axis { font-size: 11px; fill: var(--muted); }
	.lbl { font-family: var(--font); font-size: 11.5px; fill: var(--muted); }
	.even { stroke: var(--muted); stroke-width: 2; stroke-dasharray: 2 6; stroke-linecap: round; }
	.pace { fill: none; stroke: var(--muted); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
	.pace.ok { stroke: var(--ok); }
	.pace.warn { stroke: var(--warn); }
	.pace.over { stroke: var(--over); }
	/* (Not ".mark" or ".hit": the app has its own classes by those names, and they would resize these.) */
	.nowpt { fill: var(--muted); stroke: var(--panel); stroke-width: 2; }
	.nowpt.ok { fill: var(--ok); }
	.nowpt.warn { fill: var(--warn); }
	.nowpt.over { fill: var(--over); }
	.now { font-size: 13px; font-weight: 600; fill: var(--text); }
	.col { fill: transparent; }
	.say { margin: 0.6rem 0 0.25rem; font-size: 0.85rem; font-weight: 700; display: flex; align-items: center; gap: 0.45rem; }
</style>
