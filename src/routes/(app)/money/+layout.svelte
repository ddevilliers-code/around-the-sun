<script lang="ts">
	// Money's frame (batch X-1, 23 Dec 2026): the title, the way back to the dashboard and the
	// four doors (Sort, Plan, Tax, Setup). The dashboard and the working pages sit inside it.
	import { page } from '$app/state';
	import { MONEY_DOORS } from '#lib/money-screens.ts';

	let { children } = $props();
	const here = $derived(page.url.pathname.replace(/\/$/, ''));
	const door = $derived(MONEY_DOORS.find((d) => here === d.href || here.startsWith(`${d.href}/`)));
	const title = $derived(door?.label ?? 'Money');
	const waiting = $derived(Number(page.data.toSortAll ?? 0));
</script>

<svelte:head><title>{door ? `${door.label} · Money` : 'Money'} · Around the Sun</title></svelte:head>

<div class="money-desk" class:home={!door}>
	<header class="mhead">
		<div class="mtitle">
			{#if door}<a class="back" href="/money">← Money</a>{/if}
			<h1>{title}</h1>
		</div>
		<nav class="doors" aria-label="Money pages">
			{#each MONEY_DOORS as d (d.href)}
				<a href={d.href} aria-current={door?.href === d.href ? 'page' : undefined} title={d.hint}>{d.label}{#if d.href === '/money/sort' && waiting}<span class="count" aria-label="{waiting} to sort">{waiting}</span>{/if}</a>
			{/each}
		</nav>
	</header>
	{@render children()}
</div>

<style>
	.mhead { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; display: flex; align-items: flex-end; justify-content: space-between; gap: 0.75rem 1rem; flex-wrap: wrap; }
	.home .mhead { max-width: 76rem; }
	.mtitle { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
	h1 { margin: 0.6rem 0 0.5rem; }
	.back { font-size: 0.85rem; color: var(--muted); text-decoration: none; margin-top: 0.6rem; }
	.back + h1 { margin-top: 0; }
	.back:hover { color: var(--text); }
	.doors { display: flex; gap: 0.4rem; margin-bottom: 0.6rem; flex-wrap: wrap; }
	.doors a { display: inline-flex; align-items: center; gap: 0.4rem; box-sizing: border-box; min-height: 2.5rem; padding: 0 0.9rem; text-decoration: none; font-weight: 600; font-size: 0.9rem; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	.doors a:hover { border-color: var(--muted); }
	.doors a[aria-current='page'] { background: var(--text); color: var(--bg); border-color: var(--text); }
	.doors a:focus-visible, .back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	.count { font-size: 0.75rem; font-weight: 700; background: var(--text); color: var(--bg); border-radius: 0.3rem; padding: 0 0.4rem; font-variant-numeric: tabular-nums; }
	.doors a[aria-current='page'] .count { background: var(--bg); color: var(--text); }
	@media (max-width: 560px) {
		.mhead { padding: 0 0.75rem; }
		.doors { width: 100%; }
		.doors a { flex: 1 1 0; justify-content: center; padding: 0 0.4rem; }
	}
</style>
