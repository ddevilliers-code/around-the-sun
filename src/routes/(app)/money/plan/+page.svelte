<script lang="ts">
	// Money → Plan (batch X-1, 23 Dec 2026): what were the Budget and Bills tabs, as two tabs of one screen.
	import Work from '../Work.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Work {data} {form} view="plan" />
