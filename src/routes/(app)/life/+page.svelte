<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch P-1: Body & Mind opens on Habits (see +page.server.ts); this only shows if that hop fails.
	import { LIFE_TABS } from '#lib/sections.ts';
</script>

<svelte:head><title>Body & Mind · Around the Sun</title></svelte:head>

<main class="page narrow">
	<PageHead title="Body & Mind" />
	<ul>{#each LIFE_TABS as t (t.href)}<li><a href={t.href}>{t.label}</a></li>{/each}</ul>
</main>

<style>
</style>
