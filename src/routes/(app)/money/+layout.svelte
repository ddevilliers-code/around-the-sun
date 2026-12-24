<script lang="ts">
	// Money's frame (batch X-1, 23 Dec 2026): the dashboard and the working pages sit inside it,
	// under the title and the doors (src/lib/components/money/MoneyHead.svelte).
	import { page } from '$app/state';
	import { doorFor } from '#lib/money-screens.ts';
	import MoneyHead from '#lib/components/money/MoneyHead.svelte';

	let { children } = $props();
	const door = $derived(doorFor(page.url.pathname));
</script>

<svelte:head><title>{door ? `${door.label} · Money` : 'Money'} · Around the Sun</title></svelte:head>

<!-- The dashboard and Plan (batch X-2: the three boxes side by side) are wider than the other
     working pages; the header lines up with whichever it is over. -->
<div class="money-desk" class:home={!door} style:--mhead-max={door && door.href !== '/money/plan' ? null : '76rem'}>
	<MoneyHead />
	{@render children()}
</div>
