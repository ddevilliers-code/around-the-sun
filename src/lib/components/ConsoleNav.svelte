<script lang="ts">
	// Batch O-2 (Dave, 10 Dec 2026): the console menu. On a PC or iPad it's a side menu with
	// the four stages of the day (Capture, Plan, Do, Review; batch O-3) and then every area.
	// On a phone it's a bottom bar with the four stages, plus More, which opens the rest. Replaces the section wheel. Every address is the same as before.
	// Batch Z-1 (Dave, 24 Dec 2026): the side menu is the map. Under the line you are on it lists
	// that area's pages (PAGES_OF), and Money shows how many transactions are waiting to be sorted:
	// a quiet number, not an alert.
	// Batch Z-2: Do shows how today is going ("2/8": done of the tasks on today), the same sum
	// Today's own number uses. Quiet too, and only when there is something on today.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { STAGES, AREAS, EXTRAS, PINNED, PAGES_OF, areaOf, pageOn } from '#lib/sections.ts';
	import SectionIcon from './SectionIcon.svelte';

	interface Props {
		toSortCount?: number;
		developer?: boolean;
		/** A quiet dot on Settings when the last backup has a problem. */
		backupProblem?: string;
		/** Transactions in Money still to sort. Null = it could not be counted, so nothing shows. */
		moneyToSort?: number | null;
		/** Done of total for today's tasks. Null = it could not be counted, so nothing shows. */
		dayCount?: { done: number; total: number } | null;
	}
	let { toSortCount = 0, developer = false, backupProblem = '', moneyToSort = null, dayCount = null }: Props = $props();

	const extras = $derived(EXTRAS.filter((e) => e.href !== '/dev' || developer));
	const here = $derived(areaOf(page.url.pathname));
	const onPage = $derived(pageOn(page.url.pathname));
	// Batch W-1: Money is pinned (under the stages, and in the phone's bar), so it isn't listed twice.
	const others = AREAS.filter((a) => !PINNED.some((p) => p.href === a.href));
	const inMore = $derived([...others, ...extras]);
	const moreIsHere = $derived(inMore.some((s) => s.href === here));

	let more = $state(false);
	afterNavigate(() => (more = false));
</script>

{#snippet item(s: { href: string; label: string; icon: string }, big = false)}
	<a href={s.href} class="nav-item" class:big aria-current={here === s.href ? 'page' : undefined}>
		<SectionIcon icon={s.icon} size={big ? 22 : 20} /><span class="bar-mark" aria-hidden="true"></span>
		<span class="label">{s.label}</span>
		{#if s.href === '/capture' && toSortCount > 0}<span class="badge" aria-label="{toSortCount} to sort">{toSortCount}</span>{/if}
		{#if s.href === '/money' && !big && moneyToSort}<span class="count" aria-label="{moneyToSort} to sort">{moneyToSort}</span>{/if}
		{#if s.href === '/today' && !big && dayCount && dayCount.total > 0}<span class="count" aria-label="{dayCount.done} of {dayCount.total} done today">{dayCount.done}/{dayCount.total}</span>{/if}
		{#if s.href === '/settings' && backupProblem}<span class="dot" title={backupProblem} aria-label={backupProblem}></span>{/if}
	</a>
{/snippet}

<!-- Batch Z-1: the pages inside the line you are on. -->
{#snippet pages(s: { href: string; label: string })}
	{#if here === s.href && PAGES_OF[s.href]}
		<div class="pages" role="group" aria-label="{s.label} pages">
			{#each PAGES_OF[s.href] as p (p.href)}
				<a href={p.href} class="page-link" aria-current={onPage === p.href ? 'location' : undefined}>
					<span class="label">{p.label}</span>
					{#if p.href === '/money/sort' && moneyToSort}<span class="count" aria-label="{moneyToSort} to sort">{moneyToSort}</span>{/if}
				</a>
			{/each}
		</div>
	{/if}
{/snippet}

<!-- PC and iPad: the side menu. -->
<nav class="side" aria-label="Main">
	<a class="brand" href="/today">Around the Sun</a>
	<span class="group">The loop</span>
	{#each STAGES as s, i (s.href)}{@render item({ ...s, label: `${i + 1} · ${s.label}` })}{@render pages(s)}{/each}
	{#each PINNED as s (s.href)}{@render item(s)}{@render pages(s)}{/each}
	<span class="group">Areas</span>
	{#each others as s (s.href)}{@render item(s)}{@render pages(s)}{/each}
	<span class="gap"></span>
	{#each extras as s (s.href)}{@render item(s)}{/each}
</nav>

<!-- Phone: the bottom bar. -->
<nav class="bottom" aria-label="Main">
	{#each STAGES as s (s.href)}{@render item(s, true)}{/each}
	{#each PINNED as s (s.href)}{@render item(s, true)}{/each}
	<button type="button" class="nav-item big" class:on={moreIsHere} aria-haspopup="dialog" aria-expanded={more} onclick={() => (more = !more)}>
		<SectionIcon icon="more" size={22} /><span class="bar-mark" aria-hidden="true"></span>
		<span class="label">More</span>
		{#if backupProblem}<span class="dot" aria-label={backupProblem}></span>{/if}
	</button>
</nav>
{#if more}
	<button type="button" class="backdrop" aria-label="Close the menu" onclick={() => (more = false)}></button>
	<div class="sheet" role="dialog" aria-modal="true" aria-label="More areas">
		{#each inMore as s (s.href)}{@render item(s)}{/each}
		<button type="button" class="close" onclick={() => (more = false)}>Close</button>
	</div>
{/if}
<svelte:window onkeydown={(e) => e.key === 'Escape' && (more = false)} />

<style>
	.nav-item {
		position: relative; display: flex; align-items: center; gap: 0.65rem; min-height: 2.6rem; padding: 0 0.7rem;
		color: var(--muted); text-decoration: none; font: inherit; font-size: var(--t-body); font-weight: 500;
		border: none; background: none; border-radius: var(--radius); cursor: pointer;
	}
	.nav-item:hover { color: var(--text); }
	.nav-item:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
	.nav-item[aria-current='page'], .nav-item.on { color: var(--text); font-weight: 700; background: var(--nav-on); }
	.nav-item[aria-current='page'] :global(.sec-icon), .nav-item.on :global(.sec-icon) { color: var(--accent-text); filter: drop-shadow(0 0 calc(var(--lit) / 2) var(--accent)); }
	.label { flex: 1; min-width: 0; }
	.badge {
		min-width: 1.15rem; height: 1.15rem; padding: 0 0.25rem; box-sizing: border-box; display: inline-grid; place-items: center;
		background: var(--hot); color: var(--on-hot); font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; border-radius: var(--radius);
	}
	.dot { width: 8px; height: 8px; background: var(--hot); border-radius: var(--radius); flex: none; }
	/* A quiet number: how many are waiting. Never a colour that asks for you. */
	.count { flex: none; color: var(--muted); font-family: var(--font-fig); font-size: var(--t-label); font-weight: 600; font-variant-numeric: tabular-nums; }
	/* The pages inside the line you are on: a thin rail, the page you are on marked on it. */
	.pages { display: grid; margin: 0.1rem 0 0.35rem 1.25rem; border-left: 1px solid var(--line); }
	.page-link { display: flex; align-items: center; gap: 0.5rem; min-height: 1.9rem; margin-left: -1px; padding: 0 0.7rem 0 0.8rem; border-left: 2px solid transparent; color: var(--muted); font-size: var(--t-small); font-weight: 500; text-decoration: none; }
	.page-link:hover { color: var(--text); }
	.page-link:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
	.page-link[aria-current='location'] { color: var(--text); font-weight: 700; border-left-color: var(--accent); }

	.side {
		display: none; position: fixed; left: 0; top: 0; bottom: 0; z-index: 4; width: var(--side-w); box-sizing: border-box;
		flex-direction: column; gap: 0.15rem; padding: max(1rem, env(safe-area-inset-top)) 0.6rem 1rem; overflow-y: auto;
		background: var(--nav-bg); border-right: 1px solid var(--line);
	}
	.brand {
		padding: 0.2rem 0.7rem 1rem; color: var(--text); text-decoration: none;
		font-family: var(--font-head); font-weight: var(--head-weight); text-transform: var(--head-case); letter-spacing: var(--head-space); font-size: var(--t-head);
	}
	.gap { flex: 1; min-height: 1rem; }
	.group { padding: 0.7rem 0.7rem 0.2rem; font-family: var(--font-mono); font-size: var(--t-label); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
	.brand + .group { padding-top: 0; }

	.bottom {
		position: fixed; left: 0; right: 0; bottom: 0; z-index: 4; display: flex;
		background: var(--nav-bg); border-top: 1px solid var(--line); padding-bottom: env(safe-area-inset-bottom);
	}
	.big {
		flex: 1 1 0; min-width: 0; flex-direction: column; justify-content: center; gap: 0.2rem; min-height: 3.6rem; padding: 0.3rem 0.1rem;
		font-size: var(--t-label); border-radius: 0; background: none;
	}
	.big[aria-current='page'], .big.on { background: none; }
	.big .label { flex: none; }
	.big .badge { position: absolute; top: 0.3rem; left: calc(50% + 0.5rem); }
	.big .dot { position: absolute; top: 0.45rem; left: calc(50% + 0.7rem); }

	.backdrop { position: fixed; inset: 0; z-index: 6; border: none; padding: 0; background: var(--backdrop, rgba(0, 0, 0, 0.5)); cursor: default; }
	.sheet {
		position: fixed; left: 0; right: 0; bottom: 0; z-index: 7; box-sizing: border-box; display: grid; gap: 0.2rem;
		padding: 0.8rem 0.8rem max(0.8rem, env(safe-area-inset-bottom));
		background: var(--bg); border-top: 1px solid var(--line); border-radius: var(--radius) var(--radius) 0 0;
	}
	.sheet .nav-item { min-height: 3rem; font-size: var(--t-head); }
	.close { margin-top: 0.4rem; min-height: 2.75rem; font: inherit; color: var(--text); background: none; border: 1px solid var(--line); border-radius: var(--radius); cursor: pointer; }

	@media (min-width: 900px) {
		.side { display: flex; }
		.bottom, .backdrop, .sheet { display: none; }
	}
</style>
