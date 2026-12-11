<script lang="ts">
	// Batch P-1: Body & Mind opens on Habits (see +page.server.ts); this only shows if that hop fails.
	import { LIFE_TABS } from '#lib/sections.ts';
</script>

<svelte:head><title>Body & Mind · Around the Sun</title></svelte:head>

<main>
	<h1>Body & Mind</h1>
	<ul>{#each LIFE_TABS as t (t.href)}<li><a href={t.href}>{t.label}</a></li>{/each}</ul>
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
</style>
