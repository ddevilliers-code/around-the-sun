<script lang="ts">
	import TaskRow from '#lib/components/TaskRow.svelte';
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
	.leave-room { margin-top: 2.5rem; text-align: center; }
</style>
