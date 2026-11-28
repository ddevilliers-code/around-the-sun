<script lang="ts">
	import TaskRow from '#lib/components/TaskRow.svelte';
	import HabitRow from '#lib/components/HabitRow.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { shortDate } from '#lib/days.ts';
	import { duration } from '#lib/load-check.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<main>
	<h1>Today <span class="date">{shortDate(data.today)}</span></h1>
	{#if data.plannedLastNight}<p class="planned">Planned last night ✓</p>{/if}
	<Notice {form} />

	{#if data.timeline.length}
		<section>
			<h2>Fixed today</h2>
			<ul class="timeline">
				{#each data.timeline as b (b.starts + b.kind)}
					<li class={b.kind}>
						<span class="when">{b.starts}–{b.ends}</span>
						<span>{b.kind === 'event' ? b.title : `free · ${duration(b.minutes)}`}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section>
		<h2>The frog</h2>
		{#if data.frog}
			<ul><TaskRow task={data.frog} categories={data.categories} goals={data.goals} place="today" /></ul>
			{#if data.frogGoal}<p class="towards">Towards: {data.frogGoal}</p>{/if}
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
					<HabitRow habit={h.habit} rating={h.rating} minutes={data.habitMinutes[h.habit.id] ?? 0} />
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
				<TaskRow {task} categories={data.categories} goals={data.goals} place="today" />
			{/each}
		</ul>
	</section>

	{#if data.done.length}
		<section>
			<h2>Done</h2>
			<ul>
				{#each data.done as task (task.id)}
					<TaskRow {task} categories={data.categories} goals={data.goals} place="today" />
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
	.towards { font-size: 0.85rem; color: #2f6b3a; margin: 0.35rem 0 0; }
	.planned { color: #2f6b3a; font-size: 0.9rem; margin: -0.5rem 0 0.5rem; }
	.timeline li { list-style: none; display: flex; gap: 0.75rem; padding: 0.35rem 0; font-size: 0.9rem; }
	.timeline .when { font-variant-numeric: tabular-nums; color: #4a5468; min-width: 6.5rem; }
	.timeline li.event { font-weight: 600; border-left: 3px solid #1f2a44; padding-left: 0.5rem; }
	.timeline li.free { color: #2f6b3a; border-left: 3px dashed #c9dfc0; padding-left: 0.5rem; }
	.leave-room { margin-top: 2.5rem; text-align: center; }
</style>
