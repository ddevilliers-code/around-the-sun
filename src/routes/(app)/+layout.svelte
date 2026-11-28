<script lang="ts">
	import { page } from '$app/state';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const tabs = [
		{ href: '/today', label: 'Today' },
		{ href: '/dump', label: 'Dump' },
		{ href: '/plan', label: 'Plan' },
		{ href: '/goals', label: 'Goals' }
	];
</script>

<header>
	<span class="name">Around the Sun</span>
	<nav class="small-links">
		<a href="/safety" aria-current={page.url.pathname === '/safety' ? 'page' : undefined}>Safety</a>
		<form method="POST" action="/logout"><button class="link">Log out</button></form>
	</nav>
</header>

<TimerBar timer={data.timer} />

<div class="content">
	{@render children()}
</div>

<nav class="tabs" aria-label="Main">
	{#each tabs as t (t.href)}
		<a href={t.href} aria-current={page.url.pathname.startsWith(t.href) ? 'page' : undefined}>{t.label}</a>
	{/each}
</nav>

<style>
	header {
		display: flex; justify-content: space-between; align-items: center;
		max-width: 40rem; margin: 0 auto; padding: 0.75rem 1.5rem;
		padding-top: max(0.75rem, env(safe-area-inset-top));
	}
	.name { font-weight: 600; }
	.small-links { display: flex; gap: 1rem; align-items: center; font-size: 0.9rem; }
	.small-links a, .link { color: #4a5468; }
	.link { font: inherit; background: none; border: none; padding: 0; cursor: pointer; text-decoration: underline; }
	.content { padding-bottom: 5rem; }
	.tabs {
		position: fixed; left: 0; right: 0; bottom: 0;
		display: grid; grid-template-columns: repeat(4, 1fr);
		background: #fbf8f3; border-top: 1px solid #e4ddd1;
		padding-bottom: env(safe-area-inset-bottom);
	}
	.tabs a { text-align: center; padding: 0.9rem 0; color: #4a5468; text-decoration: none; }
	.tabs a[aria-current='page'] { color: #1f2a44; font-weight: 600; }
</style>
