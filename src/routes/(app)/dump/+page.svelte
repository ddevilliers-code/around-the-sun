<script lang="ts">
	import TaskRow from '#lib/components/TaskRow.svelte';
	import SortRow from '#lib/components/SortRow.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import VoiceDump, { type VoiceResult } from '#lib/components/VoiceDump.svelte';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// New items show in To sort straight away, greyed out until they're saved.
	let saving = $state<string[]>([]);
	const capture: SubmitFunction = ({ formData, formElement }) => {
		const title = String(formData.get('title') ?? '').trim();
		if (title) saving = [...saving, title];
		formElement.reset(); // empty the box straight away, ready for the next thing
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				saving = saving.filter((t) => t !== title);
			}
		};
	};
</script>

<main>
	<h1>Dump</h1>
	<Notice {form} />

	<VoiceDump ai={data.ai} result={form && 'voice' in form ? (form.voice as VoiceResult | null) : null} />

	<form method="POST" action="?/capture" class="capture" use:enhance={capture}>
		<input name="title" placeholder="Get it out of your head…" maxlength="200" autocomplete="off" required aria-label="New item" />
		<button>Add</button>
	</form>

	{#if data.toSort.length || saving.length}
		<section>
			<h2>To sort <span class="count">{data.toSort.length + saving.length}</span></h2>
			<p class="small">Give each one a category and a rank. A due date is optional.</p>
			{#if data.toSort.some((t) => t.ai_suggestion?.category_id && t.ai_suggestion?.rank)}
				<form method="POST" action="?/acceptAll" use:enhance class="accept-all">
					<button>✓ Accept all suggestions</button>
					<span class="small">Items the AI wasn’t sure about stay here for you.</span>
				</form>
			{/if}
			<ul>
				{#each saving as title, i (i)}
					<li class="saving">{title} <span class="small">saving…</span></li>
				{/each}
				{#each data.toSort as task (task.id)}
					<SortRow {task} categories={data.categories} />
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
				<TaskRow {task} categories={data.categories} goals={data.goals} place="dump" />
			{/each}
		</ul>
	</section>
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
	.capture { display: flex; gap: 0.5rem; }
	.capture input { flex: 1; }
	input, button { font: inherit; padding: 0.6rem 0.75rem; border-radius: var(--radius); border: 1px solid var(--line); }
	button { background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	section { margin-top: 1.75rem; }
	ul { padding: 0; margin: 0; }
	.small { font-size: 0.9rem; color: var(--muted); }
	.saving { list-style: none; padding: 0.6rem 0 0.6rem 2.35rem; color: var(--muted); border-bottom: 1px solid var(--line); }
	.accept-all { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; }
	.accept-all button { background: var(--accent); }
	.count { font-size: 0.9rem; font-weight: 400; color: var(--muted); }
</style>
