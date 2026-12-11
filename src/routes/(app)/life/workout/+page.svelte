<script lang="ts">
	// Batch P-1: the Workout tab. Empty on purpose: a connection to a workout app is a new
	// outside service, so it needs its own plan and Dave's OK before anything is built.
</script>

<svelte:head><title>Workout · Around the Sun</title></svelte:head>

<main>
	<h1>Workout</h1>
	<p class="soon">Coming later.</p>
	<p class="small">A connection to a workout app (Growstate) is still to be decided. Nothing is connected and nothing is sent anywhere.</p>
	<p class="small">Until then, your workout log and weekly targets are in <a href="/habits">Habits</a>.</p>
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	h1 { font-size: 1.4rem; margin: 0.5rem 0; }
	.soon { font-size: 1.1rem; }
	.small { color: var(--muted); font-size: 0.9rem; }
</style>
