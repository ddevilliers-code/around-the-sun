<script lang="ts">
	// Batch Y-1 (Dave, 24 Dec 2026: "Invoice tab's missing"): the Invoices pages sit under Money's
	// doors, so Invoices is one tap from any Money page and there is a way back. Only the header is
	// Money's; the pages themselves are untouched. (The print page is elsewhere and has no header.)
	import { page } from '$app/state';
	import MoneyHead from '#lib/components/money/MoneyHead.svelte';

	let { children } = $props();
</script>

<svelte:head><title>Invoices · Money · Around the Sun</title></svelte:head>

<!-- One invoice's page is a little wider than the list: the header lines up with each. -->
<div class="money-desk side-business" style:--mhead-max={page.params.id ? '56rem' : null}>
	<MoneyHead heading={false} />
</div>
{@render children()}
