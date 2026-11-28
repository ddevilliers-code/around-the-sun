<script lang="ts">
	import TaskRow from '#lib/components/TaskRow.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<main>
	<h1>Dump</h1>
	<Notice {form} />

	<form method="POST" action="?/capture" class="capture">
		<input name="title" placeholder="Get it out of your head…" maxlength="200" autocomplete="off" required aria-label="New item" />
		<button>Add</button>
	</form>

	{#if data.toSort.length}
		<section>
			<h2>To sort <span class="count">{data.toSort.length}</span></h2>
			<p class="small">Give each one a category and a rank. A due date is optional.</p>
			<ul>
				{#each data.toSort as task (task.id)}
					<TaskRow {task} categories={data.categories} place="to-sort" />
				{/each}
			</ul>
		</section>
	{/if}

	<section>
		<h2>Ranked</h2>
		{#if data.ranked.length === 0}
			<p class="small">Nothing here yet. Sorted items land here, most time-sensitive first.</p>
		{/if}
		<ul>
			{#each data.ranked as task (task.id)}
				<TaskRow {task} categories={data.categories} place="dump" />
			{/each}
		</ul>
	</section>
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
	.capture { display: flex; gap: 0.5rem; }
	.capture input { flex: 1; }
	input, button { font: inherit; padding: 0.6rem 0.75rem; border-radius: 0.5rem; border: 1px solid #c9c2b6; }
	button { background: #1f2a44; color: #fbf8f3; border: none; cursor: pointer; }
	section { margin-top: 1.75rem; }
	ul { padding: 0; margin: 0; }
	.small { font-size: 0.9rem; color: #4a5468; }
	.count { font-size: 0.9rem; font-weight: 400; color: #4a5468; }
</style>
