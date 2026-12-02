<script lang="ts">
	import { page, updated } from '$app/state';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const tabs = [
		{ href: '/today', label: 'Today', icon: 'today' },
		{ href: '/plan', label: 'Plan', icon: 'plan' },
		{ href: '/calendar', label: 'Calendar', icon: 'calendar' },
		{ href: '/habits', label: 'Habits', icon: 'habits' },
		{ href: '/goals', label: 'Goals', icon: 'goals' },
		// Batch F-0: its own tab for now; later it moves inside "Business finances".
		{ href: '/invoices', label: 'Invoices', icon: 'invoices' }
	] as const;
</script>

<header>
	<span class="name">Around the Sun</span>
	<nav class="small-links">
		<a href="/settings" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}>
			{#if data.backup.state === 'problem'}<span class="dot" title={data.backup.detail} aria-label={data.backup.detail}></span>{/if}Settings
		</a>
		<a href="/safety" aria-current={page.url.pathname === '/safety' ? 'page' : undefined}>Safety</a>
		<form method="POST" action="/logout"><button class="link">Log out</button></form>
	</nav>
</header>

{#if !data.db.ok}
	<!-- Batch E-0: a missing database update shows as a clear to-do, not empty lists. -->
	<p class="strip warn-strip" role="alert">{data.db.message}</p>
{/if}
{#if updated.current}
	<!-- Batch E-0: a new version is out. One quiet line, no alert (the app is silent). -->
	<button type="button" class="strip update-strip" onclick={() => location.reload()}>Update ready: tap to refresh</button>
{/if}

<TimerBar timer={data.timer} />

<div class="content">
	{@render children()}
</div>

<nav class="tabs" aria-label="Main">
	{#each tabs as t (t.href)}
		<a href={t.href} aria-current={page.url.pathname.startsWith(t.href) ? 'page' : undefined}>
			<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
				{#if t.icon === 'today'}
					<rect x="7" y="7" width="8" height="8" /><path d="M11 2 V5 M11 17 V20 M2 11 H5 M17 11 H20 M4.6 4.6 L6.3 6.3 M15.7 15.7 L17.4 17.4 M4.6 17.4 L6.3 15.7 M15.7 6.3 L17.4 4.6" />
				{:else if t.icon === 'plan'}
					<path d="M3 4 H9 V18 H3 Z M13 4 H19 V18 H13 Z" /><path d="M9 11 H13 M11 9 L13 11 L11 13" />
				{:else if t.icon === 'calendar'}
					<rect x="3" y="5" width="16" height="14" /><path d="M3 9 H19 M7 3 V6 M15 3 V6" /><rect x="6" y="12" width="3" height="3" fill="currentColor" />
				{:else if t.icon === 'habits'}
					<rect x="3" y="3" width="6" height="6" /><rect x="13" y="3" width="6" height="6" fill="currentColor" /><rect x="3" y="13" width="6" height="6" fill="currentColor" /><rect x="13" y="13" width="6" height="6" />
				{:else if t.icon === 'invoices'}
					<path d="M5 2 H14 L18 6 V20 H5 Z M14 2 V6 H18" /><path d="M8 10 H15 M8 13 H15 M8 16 H12" />
				{:else}
					<rect x="3" y="3" width="16" height="16" /><rect x="7" y="7" width="8" height="8" /><rect x="10" y="10" width="2" height="2" fill="currentColor" />
				{/if}
			</svg>
			<span>{t.label}</span>
			{#if t.icon === 'plan' && data.toSortCount > 0}
				<span class="badge attention" aria-label="{data.toSortCount} to sort">{data.toSortCount}</span>
			{/if}
		</a>
	{/each}
</nav>

<style>
	header {
		display: flex; justify-content: space-between; align-items: center; gap: 0.75rem;
		max-width: 72rem; margin: 0 auto; padding: 0.75rem 1.25rem;
		padding-top: max(0.75rem, env(safe-area-inset-top));
	}
	.name { font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; font-size: 0.8rem; white-space: nowrap; }
	.small-links { display: flex; gap: 0.7rem; align-items: center; font-family: var(--font-mono); font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.06em; }
	.small-links a, .link { color: var(--muted); text-decoration: none; }
	.small-links a[aria-current='page'] { color: var(--accent-text); }
	.link { font: inherit; font-family: var(--font-mono); font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.06em; background: none; border: none; padding: 0; cursor: pointer; white-space: nowrap; }
	.content { padding-bottom: 5.5rem; }
	.strip {
		display: block; box-sizing: border-box; width: calc(100% - 2.5rem); max-width: 69.5rem; margin: 0 auto 0.5rem;
		padding: 0.6rem 0.9rem; border-radius: var(--radius); font: inherit; font-size: 0.9rem; text-align: left;
	}
	.warn-strip { background: var(--danger-soft); border: 1px solid var(--danger); color: var(--text); }
	.update-strip { background: var(--accent-soft); border: 1px solid var(--accent); color: var(--accent-text); cursor: pointer; min-height: 2.5rem; }
	.tabs {
		position: fixed; left: 0; right: 0; bottom: 0; z-index: 4;
		display: grid; grid-template-columns: repeat(6, 1fr);
		background: var(--nav-bg); border-top: 1px solid var(--line);
		padding-bottom: env(safe-area-inset-bottom);
	}
	@media (min-width: 900px) { .tabs { padding-left: max(0px, calc((100% - 48rem) / 2)); padding-right: max(0px, calc((100% - 48rem) / 2)); } }
	.tabs a {
		position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.2rem;
		padding: 0.55rem 0 0.6rem; color: var(--muted); text-decoration: none;
		font-size: 0.66rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
		border-top: 2px solid transparent;
	}
	.tabs a[aria-current='page'] { color: var(--accent-text); background: var(--nav-on); border-top-color: var(--accent); }
	@media (max-width: 420px) { .tabs a { font-size: 0.58rem; letter-spacing: 0.02em; min-width: 0; } }
	.dot { display: inline-block; width: 7px; height: 7px; background: var(--hot); margin-right: 0.35rem; vertical-align: middle; }
	.badge {
		position: absolute; top: 0.4rem; left: 58%; min-width: 1.1rem; height: 1.1rem; padding: 0 0.2rem; box-sizing: border-box;
		display: grid; place-items: center; background: var(--hot); color: var(--on-hot);
		font-family: var(--font-mono); font-size: 0.65rem;
	}
</style>
