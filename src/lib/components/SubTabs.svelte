<script lang="ts">
	// Batch P-1: the tabs inside an area (Body & Mind: Habits, Goals, Food, Workout; Plan's
	// Scheduled tab). Each tab is a page of its own, so these are plain links.
	import { page } from '$app/state';
	import { subTabsFor } from '#lib/sections.ts';

	const strip = $derived(subTabsFor(page.url.pathname));
</script>

{#if strip}
	<nav class="subtabs" aria-label="{strip.label} tabs">
		{#each strip.tabs as t (t.href)}
			<a href={t.href} aria-current={strip.on === t.href ? 'page' : undefined}>{t.label}</a>
		{/each}
	</nav>
{/if}

<style>
	.subtabs { display: flex; gap: 0.3rem; max-width: 52rem; margin: 0 auto 0.75rem; padding: 0 0.75rem; overflow-x: auto; }
	a {
		flex: 1 1 0; min-width: max-content; min-height: 2.6rem; padding: 0 0.6rem; display: flex; align-items: center; justify-content: center;
		font-size: 0.85rem; text-decoration: none; color: var(--muted); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
	}
	a:hover { color: var(--text); }
	a[aria-current='page'] { color: var(--on-accent); background: var(--accent); border-color: var(--accent); font-weight: 700; }
	a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
