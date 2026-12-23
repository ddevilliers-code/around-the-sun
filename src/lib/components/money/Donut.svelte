<script lang="ts">
	// "Where it went" (batch X-1; Dave asked for pie charts): one side's spending for the month
	// as a ring, biggest first, bills included. One colour, stepping lighter down the list,
	// because these amounts are neither good nor bad: the side's own colour (batch Y-1: green
	// for Personal, blue for the business, so blue only ever means the business). Every slice
	// is also written out beside it with its amount and share, so nothing depends on telling
	// the steps apart.
	import { formatMoney } from '#lib/money.ts';
	import { monthWords, wholeDollars, type DashSide } from '#lib/money-dash.ts';

	let { s, today }: { s: DashSide; today: string } = $props();
	const fmt = wholeDollars;

	const R = 54;
	const WIDTH = 24;
	const AROUND = 2 * Math.PI * R;
	const GAP = 3;
	/** How much of the side's colour each step keeps (the rest is the card's own colour). */
	const STEPS = [100, 82, 66, 52, 41, 32];
	const tone = (i: number, rest: boolean) => (rest ? 'color-mix(in srgb, var(--muted) 55%, var(--panel))' : `color-mix(in srgb, var(--data) ${STEPS[Math.min(i, STEPS.length - 1)]}%, var(--panel))`);
	const share = (cents: number, total: number) => {
		const pct = (cents / total) * 100;
		return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
	};

	const total = $derived(s.share.total);
	const parts = $derived.by(() => {
		let at = 0;
		return s.share.rows.map((r, i) => {
			const len = total > 0 ? (r.cents / total) * AROUND : 0;
			const one = s.share.rows.length === 1;
			const part = { ...r, colour: tone(i, r.rest !== undefined), dash: `${Math.max(len - (one ? 0 : GAP), 0.5).toFixed(2)} ${(AROUND - Math.max(len - (one ? 0 : GAP), 0.5)).toFixed(2)}`, offset: (-at).toFixed(2), pct: total > 0 ? share(r.cents, total) : '' };
			at += len;
			return part;
		});
	});
	const when = $derived(monthWords(s.month.clock, today));
</script>

{#if total > 0}
	<div class="wrap">
		<svg width="168" height="168" viewBox="0 0 160 160" role="img" aria-label="{s.label} spending by category {when}: {parts.map((p) => `${p.label} ${fmt(p.cents)}`).join(', ')}">
			<g transform="rotate(-90 80 80)">
				{#each parts as p (p.label)}
					<circle cx="80" cy="80" r={R} fill="none" style:stroke={p.colour} stroke-width={WIDTH} stroke-dasharray={p.dash} stroke-dashoffset={p.offset}><title>{p.label}: {formatMoney(p.cents)} ({p.pct})</title></circle>
				{/each}
			</g>
			<text class="fig mid" x="80" y="78" text-anchor="middle">{fmt(total)}</text>
			<text class="sub" x="80" y="96" text-anchor="middle">{s.month.clock.finished ? 'spent' : 'spent so far'}</text>
		</svg>
		<ul>
			{#each parts as p (p.label)}
				<li title="{p.label}: {formatMoney(p.cents)}">
					<i class="sq" style:background={p.colour}></i>
					<span class="name">{p.label}</span>
					<span class="fig amt">{fmt(p.cents)}</span>
					<span class="fig pct">{p.pct}</span>
				</li>
			{/each}
		</ul>
	</div>
	<p class="mnote foot">Everything spent {when}, bills included. Biggest first. Moves between your own accounts and other currencies are left out.</p>
{:else}
	<p class="mnote">Nothing spent on this side {when}.</p>
{/if}

<style>
	.wrap { display: flex; align-items: center; gap: 1.3rem; flex-wrap: wrap; }
	svg { flex: none; }
	.mid { font-size: 19px; font-weight: 600; fill: var(--text); }
	.sub { font-family: var(--font); font-size: 11px; fill: var(--muted); }
	ul { list-style: none; margin: 0; padding: 0; flex: 1 1 12.5rem; min-width: 0; display: flex; flex-direction: column; gap: 0.45rem; }
	li { display: flex; align-items: center; gap: 0.55rem; font-size: 0.85rem; }
	.sq { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 2px; }
	.name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.amt { font-weight: 500; }
	.pct { width: 2.4rem; text-align: right; font-size: 0.78rem; color: var(--muted); }
	.foot { margin-top: 0.9rem; }
</style>
