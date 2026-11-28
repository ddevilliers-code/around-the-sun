<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<main>
	<h1>Around the Sun</h1>
	<p>You're logged in as <strong>{data.displayName ?? data.email}</strong>.</p>
	<p>Nothing here yet. This is the empty foundation.</p>
	<p><a href="/safety">Safety: pause switch, approvals and activity log</a></p>
	<form method="POST" action="/logout"><button>Log out</button></form>
</main>

<style>
	main { max-width: 32rem; margin: 4rem auto; padding: 0 1.5rem; }
	button { font: inherit; padding: 0.5rem 0.9rem; border-radius: 0.5rem; border: 1px solid #c9c2b6; background: none; cursor: pointer; }
</style>
