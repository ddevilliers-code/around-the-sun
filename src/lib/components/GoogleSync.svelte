<script lang="ts">
	// Batch S-1: the screen opens first; if a Google Calendar sync is due, it then runs behind
	// the page and the screen refreshes. Quiet: nothing pops up, whatever happens.
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';

	let { due }: { due: boolean } = $props();
	onMount(() => {
		if (due) fetch('/calendar/sync', { method: 'POST' }).then((r) => r.json()).then((j) => j.ran && invalidateAll()).catch(() => {});
	});
</script>
