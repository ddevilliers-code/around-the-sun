<script lang="ts">
	// Money → Tax (batch X-1, 23 Dec 2026): what was the Income & tax tab, on its own screen.
	import Work from '../Work.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Work {data} {form} view="income" />
