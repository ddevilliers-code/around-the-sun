<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch Q-1: the Workout tab is your own workout log and weekly targets (moved here from
	// Habits). A connection to a workout app is a new outside service, so it still needs its
	// own plan and Dave's OK: nothing is connected and nothing is sent anywhere.
	import WorkoutsFold from '#lib/components/WorkoutsFold.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>Workout · Around the Sun</title></svelte:head>

<main class="page narrow">
	<PageHead title="Workout" />
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />
	<WorkoutsFold today={data.today} {...data.fitness} />
	<p class="small">A connection to a workout app is still to be decided. Nothing is connected.</p>
</main>

<style>
	.small { color: var(--muted); font-size: var(--t-body); }
</style>
