<script lang="ts">
	// Money's dashboard (batch X-1, 23 Dec 2026).
	import Work from './Work.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Work {data} {form} view="overview" />
