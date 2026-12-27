<script lang="ts">
	// The top of every Money page (batch X-1; its own part from batch Y-1, 24 Dec 2026): the title,
	// the way back to the dashboard and the doors (Sort, Plan, Tax, Invoices, Setup). Money's own
	// pages and the Invoices pages both show it, so Invoices is one tap away and reads as part of
	// Money. The Invoices door carries the business's blue square: it is the business's own page.
	// On the dashboard the title also carries the month stepper ("December 2026 · Day 23 of 31").
	// Batch Z-3: from 900px wide the side menu lists the same doors, so this row shows only below that.
	// Batch X-2: so does Plan's Budget tab, for the month its plan is about (`/money/plan?m=2027-01`).
	import { page } from '$app/state';
	import { MONEY_DOORS, doorFor } from '#lib/money-screens.ts';

	interface Props {
		/** Show the page's name as the heading. Off where the page has its own (the Invoices pages). */
		heading?: boolean;
	}
	let { heading = true }: Props = $props();
	const door = $derived(doorFor(page.url.pathname));
	const title = $derived(door?.label ?? 'Money');
	const waiting = $derived(Number(page.data.toSortAll ?? 0));

	// The month a page is about: the dashboard's, from its own loader, or the plan's on Plan's
	// Budget tab (the other working pages don't have one).
	const month = $derived.by(() => {
		const d = page.data;
		const onPlan = door?.href === '/money/plan' && page.url.searchParams.get('tab') !== 'bills';
		const src = onPlan ? d.plan : door ? null : d;
		if (!src || typeof src.monthName !== 'string') return null;
		const home = onPlan ? '/money/plan' : '/money';
		const thisMonth = String(d.today ?? '').slice(0, 7);
		const to = (m: unknown) => (typeof m !== 'string' ? null : m === thisMonth ? home : `${home}?m=${m}`);
		const clock = src.sides?.personal?.month?.clock as { day: number; days: number; finished: boolean } | undefined;
		const where = !clock ? '' : clock.finished ? 'Finished' : clock.day <= 0 ? 'Still to come' : `Day ${clock.day} of ${clock.days}`;
		return { name: src.monthName as string, before: to(src.before), after: to(src.after), where, isThisMonth: !!src.isThisMonth, home };
	});
</script>

<header class="mhead">
	<div class="mtitle" class:with-month={!!month} class:has-back={!!door}>
		{#if door}<a class="back" href="/money">← Money</a>{/if}
		{#if heading}<h1>{title}</h1>{/if}
		{#if month}
			<div class="month" aria-label="Month">
				{#if month.before}
					<a class="ib" href={month.before} aria-label="Month before" data-sveltekit-reset="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></a>
				{:else}
					<span class="ib off" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg></span>
				{/if}
				<span class="mname" aria-live="polite">{month.name}</span>
				{#if month.after}
					<a class="ib" href={month.after} aria-label="Month after" data-sveltekit-reset="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></a>
				{:else}
					<span class="ib off" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7" /></svg></span>
				{/if}
				{#if month.where}<span class="where">{month.where}</span>{/if}
				{#if !month.isThisMonth}<a class="now" href={month.home} data-sveltekit-reset="false">Back to this month</a>{/if}
			</div>
		{/if}
	</div>
	<nav class="doors" aria-label="Money pages">
		{#each MONEY_DOORS as d (d.href)}
			<a href={d.href} class:side-business={d.href === '/invoices'} class:side-mark={d.href === '/invoices'} aria-current={door?.href === d.href ? 'page' : undefined} title={d.hint}>{d.label}{#if d.href === '/money/sort' && waiting}<span class="count" aria-label="{waiting} to sort">{waiting}</span>{/if}</a>
		{/each}
	</nav>
</header>

<style>
	.mhead { max-width: var(--mhead-max, 52rem); margin: 0; padding: 0 var(--page-pad); display: flex; align-items: flex-end; justify-content: space-between; gap: 0.75rem 1rem; flex-wrap: wrap; }
	.mtitle { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
	.mtitle.with-month { flex-direction: row; align-items: center; flex-wrap: wrap; gap: 0.25rem 1.25rem; }
	h1 { margin: 0.6rem 0 0.5rem; }
	.back { font-size: 0.85rem; color: var(--muted); text-decoration: none; margin-top: 0.6rem; }
	.back + h1 { margin-top: 0; }
	.back:hover { color: var(--text); }
	.month { display: inline-flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; margin-bottom: 0.1rem; }
	.ib { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; box-sizing: border-box; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); color: var(--text); }
	.ib:hover { border-color: var(--muted); }
	.ib.off { opacity: 0.35; }
	.mname { font-size: 0.95rem; font-weight: 700; padding: 0 0.35rem; white-space: nowrap; }
	.where { font-size: 0.8rem; color: var(--muted); margin-left: 0.5rem; white-space: nowrap; }
	.now { font-size: 0.8rem; margin-left: 0.5rem; white-space: nowrap; }
	.doors { display: flex; gap: 0.4rem; margin-bottom: 0.6rem; flex-wrap: wrap; }
	.doors a { display: inline-flex; align-items: center; gap: 0.4rem; box-sizing: border-box; min-height: 2.5rem; padding: 0 0.9rem; text-decoration: none; font-weight: 600; font-size: 0.9rem; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	.doors a:hover { border-color: var(--muted); }
	.doors a[aria-current='page'] { background: var(--text); color: var(--bg); border-color: var(--text); }
	.doors a:focus-visible, .back:focus-visible, .ib:focus-visible, .now:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
	.count { font-size: 0.75rem; font-weight: 700; background: var(--text); color: var(--bg); border-radius: 0.3rem; padding: 0 0.4rem; font-variant-numeric: tabular-nums; }
	.doors a[aria-current='page'] .count { background: var(--bg); color: var(--text); }
	@media (min-width: 900px) { .doors { display: none; } }
	@media (max-width: 560px) {
		.mtitle.with-month { justify-content: space-between; width: 100%; }
		/* With a way back (Plan), the way back and the title stay together on the left; the month goes under them. */
		.mtitle.with-month.has-back { justify-content: flex-start; }
		.doors { width: 100%; }
		/* Five doors in one row on a phone (batch Y-1): a little smaller, each as wide as its word needs. */
		.doors { gap: 0.3rem; }
		.doors a { flex: 1 1 auto; justify-content: center; padding: 0 0.3rem; font-size: 0.82rem; gap: 0.3rem; }
	}
</style>
