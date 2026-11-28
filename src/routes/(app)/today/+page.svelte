<script lang="ts">
	import TaskRow from '#lib/components/TaskRow.svelte';
	import HabitRow from '#lib/components/HabitRow.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<main>
	<h1>Today <span class="date">{shortDate(data.today)}</span></h1>
	<Notice {form} />

	<section>
		<h2>The frog</h2>
		{#if data.frog}
			<ul><TaskRow task={data.frog} categories={data.categories} place="today" /></ul>
		{:else}
			<p class="small">No frog yet. Pick the one task that would make today a win and press “Make frog”.</p>
		{/if}
	</section>

	<section>
		<h2>Habits <a class="manage" href="/habits">Manage habits</a></h2>
		{#if !data.hasHabits}
			<p class="small">No habits yet. <a href="/habits">Switch some on</a> from the starter list or add your own.</p>
		{:else if data.routines.length === 0}
			<p class="small">No habits due today.</p>
		{/if}
		{#each data.routines as r (r.value)}
			<h3>{r.label}</h3>
			<ul>
				{#each r.habits as h (h.habit.id)}
					<HabitRow habit={h.habit} rating={h.rating} />
				{/each}
			</ul>
		{/each}
	</section>

	<section>
		<h2>Also today</h2>
		{#if data.todo.length === 0}
			<p class="small">Nothing else on today. Use “Do today” in the <a href="/dump">Dump</a> to add things.</p>
		{/if}
		<ul>
			{#each data.todo as task (task.id)}
				<TaskRow {task} categories={data.categories} place="today" />
			{/each}
		</ul>
	</section>

	{#if data.done.length}
		<section>
			<h2>Done</h2>
			<ul>
				{#each data.done as task (task.id)}
					<TaskRow {task} categories={data.categories} place="today" />
				{/each}
			</ul>
		</section>
	{/if}

	<p class="small leave-room">Leave room for yourself.</p>
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
	.date { font-size: 1rem; font-weight: 400; color: #4a5468; }
	section { margin-top: 1.5rem; }
	ul { padding: 0; margin: 0; }
	.small { font-size: 0.9rem; color: #4a5468; }
	h3 { font-size: 0.95rem; margin: 1rem 0 0.25rem; color: #4a5468; }
	.manage { font-size: 0.85rem; font-weight: 400; margin-left: 0.5rem; color: #4a5468; }
	.leave-room { margin-top: 2.5rem; text-align: center; }
</style>
