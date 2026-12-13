<script lang="ts">
	// Batch Q-1: the Workout tab is your own workout log and weekly targets (moved here from
	// Habits). A connection to a workout app is a new outside service, so it still needs its
	// own plan and Dave's OK: nothing is connected and nothing is sent anywhere.
	import WorkoutsFold from '#lib/components/WorkoutsFold.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>Workout · Around the Sun</title></svelte:head>

<main>
	<h1>Workout</h1>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />
	<WorkoutsFold today={data.today} {...data.fitness} />
	<p class="small">A connection to a workout app is still to be decided. Nothing is connected.</p>
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	h1 { font-size: 1.4rem; margin: 0.5rem 0; }
	.small { color: var(--muted); font-size: 0.9rem; }
</style>
