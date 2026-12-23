<script lang="ts">
	// Money → Setup (batch X-1, 23 Dec 2026): what was the Accounts tab (accounts, rules, bank feed), on its own screen.
	import Work from '../Work.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Work {data} {form} view="accounts" />
