<script lang="ts">
	// "Money in" on Money's plan page (batch X-2, Dave's plan of 23 Dec 2026): the real money that
	// has landed on one side in one month, by where it came from. Never a guess: a usual month is
	// shown beside it as an estimate (the average of up to three full months), and says so. Money
	// moved in from your other side ("from your business") counts here; it is only known where
	// both halves of the move were found. Read-only.
	import { formatMoney } from '#lib/money.ts';
	import { inLabel, monthWords, usualMonths, wholeDollars } from '#lib/money-dash.ts';
	import type { PlanData, PlanSide } from '#lib/server/money/plan.ts';

	interface Props {
		plan: PlanData;
		p: PlanSide;
		today: string;
	}
	let { plan, p, today }: Props = $props();

	const fmt = wholeDollars;
	const i = $derived(p.moneyIn);
	const clock = $derived(p.month.clock);
	const when = $derived(monthWords(clock, today));
	const business = $derived(p.side === 'business');
	const rows = $derived([
		...i.byType.map((t) => ({ key: t.type, label: inLabel(t.type), sub: `${t.payments} ${t.payments === 1 ? 'payment' : 'payments'}`, cents: t.cents, untagged: t.type === 'untagged' })),
		...(i.fromOtherSide ? [{ key: 'other-side', label: business ? 'From your personal accounts' : 'From your business', sub: business ? 'put into the business' : 'paid yourself', cents: i.fromOtherSide, untagged: false }] : [])
	]);
	const top = $derived(Math.max(1, ...rows.map((r) => r.cents)));
</script>

<section class="mcard in" aria-label="Money in: {p.label}, {plan.monthName}">
	<div class="head">
		<h2 class="mlabel">Money in</h2>
		<p class="mnote">
			Real money that has landed, not a guess.
			{#if p.usualIn}A usual month is about <span class="fig">{fmt(p.usualIn.cents)}</span> (an estimate: the average of {usualMonths(p.usualIn.months)}).{:else}There isn’t a full month of history yet for a usual-month estimate.{/if}
		</p>
	</div>
	<div class="body">
		<p class="total" title={formatMoney(i.total)}>
			<span class="fig n">{fmt(i.total)}</span>
			<span class="w">{clock.finished ? `in ${when === 'this month' ? when : when.slice(3)}` : clock.day <= 0 ? 'in so far: this month hasn’t started' : `in so far ${when}`}</span>
		</p>
		{#if rows.length}
			<ul class="rows">
				{#each rows as r (r.key)}
					<li>
						<span class="r-top">
							<span class="r-name">{r.label} <span class="sub">· {r.sub}</span>{#if r.untagged}{' '}<a href="/money/tax">Tag it on Tax</a>{/if}</span>
							<span class="fig amt" title={formatMoney(r.cents)}>{fmt(r.cents)}</span>
						</span>
						<span class="track" aria-hidden="true"><span style:width="{Math.round((r.cents / top) * 100)}%"></span></span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mnote none">Nothing has landed on this side {when}.</p>
		{/if}
	</div>
	{#if i.toOtherSide}
		<p class="mnote">{fmt(i.toOtherSide)} was moved to {business ? 'your personal accounts (paid yourself)' : 'the business'}: not a cost, and one of the jobs above.</p>
	{/if}
	<p class="mnote">Moves between your own accounts on the same side, and money in other currencies, are left out.</p>
</section>

<style>
	.in { display: flex; flex-direction: column; gap: 0.8rem; }
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.3rem 1.5rem; flex-wrap: wrap; }
	h2 { color: var(--text); }
	.body { display: grid; grid-template-columns: minmax(9rem, auto) minmax(0, 1fr); gap: 0.8rem 1.75rem; align-items: center; }
	@media (max-width: 699px) { .body { grid-template-columns: minmax(0, 1fr); } }
	.total { margin: 0; display: flex; flex-direction: column; gap: 0.3rem; }
	.n { font-size: 1.9rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1; }
	.w { font-size: 0.85rem; color: var(--muted); }
	.rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.7rem; }
	.rows li { display: flex; flex-direction: column; gap: 0.3rem; }
	.r-top { display: flex; justify-content: space-between; align-items: baseline; gap: 0.25rem 0.75rem; flex-wrap: wrap; }
	.r-name { font-size: 0.88rem; font-weight: 700; min-width: 0; }
	.sub { color: var(--muted); font-weight: 400; font-size: 0.8rem; }
	.r-name a { font-size: 0.8rem; font-weight: 400; }
	.amt { font-weight: 600; font-size: 0.9rem; }
	.track { display: block; height: 8px; background: var(--track); border-radius: 2px; }
	.track span { display: block; height: 100%; min-width: 2px; border-radius: 2px; background: var(--data); }
	.none { align-self: center; }
</style>
