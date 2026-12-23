<script lang="ts">
	// "In and out" (batch X-1): one side's money in and money out, as pairs of bars: the last six
	// months, or the last eight weeks. Neither is good or bad, so no orange or red here: money
	// in is the side's own colour (batch Y-1: green for Personal, blue for the business), money
	// out is grey. The latest pair is also said in words, and every figure is in a table underneath.
	import { formatMoney } from '#lib/money.ts';
	import { monthLabel } from '#lib/money-month.ts';
	import { axisStep, dayMonth, monthShort, wholeDollars, type DashSide } from '#lib/money-dash.ts';
	import { shortDate } from '#lib/days.ts';

	let { s, today, span }: { s: DashSide; today: string; span: 'months' | 'weeks' } = $props();
	const fmt = wholeDollars;

	// The drawing is as wide as the space it is given (300 to 520), so labels stay readable on a phone.
	let wide = $state(520);
	const W = $derived(Math.min(520, Math.max(300, Math.round(wide))));
	const H = 214;
	const PL = 56;
	const PR = 8;
	const PT = 16;
	const PB = 26;

	const year = $derived(Number(today.slice(0, 4)));
	const rows = $derived(
		span === 'months'
			? s.months.map((m) => ({ key: m.month, short: monthShort(m.month), long: monthLabel(m.month), inCents: m.inCents, outCents: m.outCents }))
			: s.weeks.map((w) => ({ key: w.from, short: dayMonth(w.from), long: `Week from ${shortDate(w.from, year)}`, inCents: w.inCents, outCents: w.outCents }))
	);
	const g = $derived.by(() => {
		const top = Math.max(0, ...rows.flatMap((r) => [r.inCents, r.outCents]));
		const step = axisStep(top);
		const max = Math.max(step, Math.ceil(top / step) * step);
		const y = (v: number) => H - PB - (Math.max(v, 0) / max) * (H - PT - PB);
		const slot = (W - PL - PR) / Math.max(rows.length, 1);
		const bw = Math.min(18, Math.max(6, slot / 2 - 6));
		// When the slots are narrow (eight weeks on a phone) every second label is written, counting back from the latest.
		const every = slot < 40 ? 2 : 1;
		const lines: { y: number; label: string }[] = [];
		for (let v = 0; v <= max; v += step) lines.push({ y: y(v), label: fmt(v) });
		return {
			top,
			lines,
			base: H - PB,
			bars: rows.map((r, i) => {
				const cx = PL + slot * i + slot / 2;
				return { ...r, cx, x0: PL + slot * i, slot, bw, yin: y(r.inCents), yout: y(r.outCents), last: i === rows.length - 1, named: (rows.length - 1 - i) % every === 0 };
			})
		};
	});
	const latest = $derived(rows.length ? rows[rows.length - 1] : null);
	// "December so far", "November 2026", "This week so far".
	const latestWords = $derived.by(() => {
		if (!latest) return '';
		if (span === 'weeks') return s.month.clock.finished ? latest.long : 'This week so far';
		return s.month.clock.finished ? latest.long : `${latest.long.split(' ')[0]} so far`;
	});
</script>

{#if g.top > 0}
	<div class="key"><span><i class="sq in"></i>Money in</span><span><i class="sq out"></i>Money out</span></div>
	<div class="plot" bind:clientWidth={wide}>
	<svg viewBox="0 0 {W} {H}" role="img" aria-label="{s.label} money in and money out, {span === 'months' ? `the last ${rows.length} months` : `the last ${rows.length} weeks`}: {rows.map((r) => `${r.long} ${fmt(r.inCents)} in, ${fmt(r.outCents)} out`).join('; ')}">
		{#each g.lines as l (l.y)}
			<line class="grid" x1={PL} x2={W - PR} y1={l.y} y2={l.y} />
			<text class="fig axis" x={PL - 8} y={l.y + 4} text-anchor="end">{l.label}</text>
		{/each}
		{#each g.bars as b (b.key)}
			{#if b.inCents > 0}<rect class="in" x={b.cx - b.bw - 1} y={b.yin} width={b.bw} height={g.base - b.yin} rx="2" />{/if}
			{#if b.outCents > 0}<rect class="out" x={b.cx + 1} y={b.yout} width={b.bw} height={g.base - b.yout} rx="2" />{/if}
			{#if b.named}<text class="lbl" class:last={b.last} x={b.cx} y={H - 6} text-anchor="middle">{b.short}</text>{/if}
			<rect class="col" x={b.x0} y={PT} width={b.slot} height={H - PT - PB}><title>{b.long}: {formatMoney(b.inCents)} in, {formatMoney(b.outCents)} out</title></rect>
		{/each}
	</svg>
	</div>
	{#if latest}<p class="say">{latestWords}: {fmt(latest.inCents)} in, {fmt(latest.outCents)} out.</p>{/if}
{:else}
	<p class="say plain">Nothing came in or went out on this side in {span === 'months' ? 'these months' : 'these weeks'}.</p>
{/if}
<p class="mnote">From your transactions. Money in is what landed; money out is everything spent, bills included. Moves between your own accounts and other currencies are left out.</p>
{#if g.top > 0}
	<details class="figs">
		<summary>The figures</summary>
		<table>
			<thead><tr><th scope="col">{span === 'months' ? 'Month' : 'Week from'}</th><th scope="col">In</th><th scope="col">Out</th></tr></thead>
			<tbody>
				{#each rows as r (r.key)}
					<tr><th scope="row">{span === 'months' ? r.long : shortDate(r.key, year)}</th><td class="fig">{formatMoney(r.inCents)}</td><td class="fig">{formatMoney(r.outCents)}</td></tr>
				{/each}
			</tbody>
		</table>
	</details>
{/if}

<style>
	.key { display: flex; align-items: center; gap: 1rem; margin-bottom: 0.5rem; font-size: 0.78rem; color: var(--muted); }
	.key span { display: inline-flex; align-items: center; gap: 0.4rem; }
	.sq { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
	.sq.in, rect.in { background: var(--data); fill: var(--data); }
	.sq.out, rect.out { background: color-mix(in srgb, var(--muted) 82%, var(--panel)); fill: color-mix(in srgb, var(--muted) 82%, var(--panel)); }
	.plot { max-width: 520px; }
	svg { width: 100%; height: auto; display: block; }
	.grid { stroke: var(--line); stroke-width: 1; }
	.axis { font-size: 11px; fill: var(--muted); }
	.lbl { font-family: var(--font); font-size: 11.5px; font-weight: 500; fill: var(--muted); }
	.lbl.last { font-weight: 700; fill: var(--text); }
	.col { fill: transparent; }
	.say { margin: 0.6rem 0 0.25rem; font-size: 0.85rem; font-weight: 700; }
	.say.plain { font-weight: 400; color: var(--muted); margin-top: 0; }
	.figs { margin-top: 0.5rem; font-size: 0.8rem; }
	.figs summary { cursor: pointer; color: var(--muted); }
	table { border-collapse: collapse; margin-top: 0.4rem; width: 100%; max-width: 24rem; }
	th, td { padding: 0.25rem 0.4rem; border-bottom: 1px solid var(--line); text-align: right; font-weight: 400; }
	th:first-child { text-align: left; }
	thead th { color: var(--muted); font-size: 0.72rem; }
</style>
