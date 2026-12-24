<script lang="ts">
	// The pages inside an area, as one slim line under the top bar (batch Z-1, 24 Dec 2026). It
	// replaced the rows of tab buttons and links each screen had (batch P-1's tabs among them).
	// Shown on a phone and an iPad held upright; on a PC the side menu lists the same pages.
	// Each one is a page of its own, so these are plain links.
	import { page } from '$app/state';
	import { subTabsFor } from '#lib/sections.ts';

	const strip = $derived(subTabsFor(page.url.pathname));
</script>

{#if strip}
	<nav class="strip" aria-label="{strip.label} pages">
		{#each strip.tabs as t (t.href)}
			<a href={t.href} aria-current={strip.on === t.href ? 'page' : undefined}>{t.label}</a>
		{/each}
	</nav>
{/if}

<style>
	.strip { display: flex; gap: 1.25rem; padding: 0 var(--page-pad); overflow-x: auto; scrollbar-width: none; background: var(--bg); border-bottom: 1px solid var(--line); }
	.strip::-webkit-scrollbar { display: none; }
	a { flex: none; display: inline-flex; align-items: center; min-height: var(--ctl); margin-bottom: -1px; border-bottom: 2px solid transparent; color: var(--muted); font-size: var(--t-body); font-weight: 600; white-space: nowrap; text-decoration: none; }
	a:hover { color: var(--text); }
	a[aria-current='page'] { color: var(--text); font-weight: 700; border-bottom-color: var(--accent); }
	a:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
	@media (min-width: 900px) { .strip { display: none; } }
</style>
