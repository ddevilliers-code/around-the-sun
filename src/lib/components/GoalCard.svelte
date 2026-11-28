<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { shortDate } from '#lib/days.ts';
	import GoalForm from './GoalForm.svelte';

	interface Props {
		goal: {
			id: string;
			title: string;
			level: string;
			category_id: string;
			parent_id: string | null;
			target_date: string;
			status: string;
			parentTitle: string | null;
			misses: number;
			progress: { parts: string[]; allTasksDone: boolean; percent: number | null };
		};
		today: string;
		categories: { id: string; name: string }[];
		levels: readonly { value: string; label: string; defaultDate: string }[];
		parents: { id: string; title: string; level: string }[];
		/** Called when "Reached it" is pressed, for the celebration. */
		onreach: () => void;
	}
	let { goal, today, categories, levels, parents, onreach }: Props = $props();

	let editOpen = $state(false);
	let leaving = $state(false);
	const categoryName = $derived(categories.find((c) => c.id === goal.category_id)?.name ?? '');

	const reach: SubmitFunction = () => {
		leaving = true;
		onreach();
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				leaving = false;
			}
		};
	};
	const leave: SubmitFunction = () => {
		leaving = true;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				leaving = false;
			}
		};
	};
	const save: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') editOpen = false;
	};
</script>

{#if !leaving}
	<li class:missed={goal.status === 'missed'}>
		<div class="top">
			<span class="title">{goal.title}</span>
			<span class="by">{goal.status === 'missed' ? 'missed · was due' : 'by'} {shortDate(goal.target_date)}</span>
		</div>
		<div class="meta">
			{categoryName}{goal.parentTitle ? ` · part of “${goal.parentTitle}”` : ''}{goal.misses
				? ` · missed ${goal.misses} time${goal.misses === 1 ? '' : 's'} before`
				: ''}
		</div>
		{#if goal.progress.percent !== null}
			<div class="bar" aria-hidden="true"><span style="width: {goal.progress.percent}%"></span></div>
			<div class="meta">{goal.progress.parts.join(' · ')}</div>
		{:else}
			<div class="meta quiet">Nothing linked yet. Link tasks or habits to it from their Edit box.</div>
		{/if}
		{#if goal.progress.allTasksDone && goal.status === 'active'}
			<p class="ask">All linked tasks are done. Reached it?</p>
		{/if}

		<div class="btns">
			<form method="POST" action="?/reach" use:enhance={reach}>
				<input type="hidden" name="id" value={goal.id} /><button>Reached it 🎉</button>
			</form>
			{#if goal.status === 'missed'}
				<form method="POST" action="?/newDate" use:enhance={save} class="inline">
					<input type="hidden" name="id" value={goal.id} />
					<input type="date" name="target_date" min={today} required aria-label="New date" />
					<button class="plain">New date</button>
				</form>
			{/if}
			<details bind:open={editOpen}>
				<summary>Edit</summary>
				<form method="POST" action="?/update" use:enhance={save} class="edit">
					<input type="hidden" name="id" value={goal.id} />
					<GoalForm {categories} {levels} {parents} {goal} />
					<div class="btns">
						<button>Save</button>
						<button formaction="?/letGo" class="plain" onclick={() => (leaving = true)}>Let go</button>
					</div>
				</form>
			</details>
		</div>
	</li>
{/if}

<style>
	li { list-style: none; padding: 0.7rem 0; border-bottom: 1px solid #eee7dc; }
	.top { display: flex; justify-content: space-between; gap: 0.75rem; }
	.title { font-weight: 600; }
	.by { font-size: 0.8rem; color: #4a5468; white-space: nowrap; }
	li.missed .by { color: #9b2c2c; }
	.meta { font-size: 0.82rem; color: #4a5468; margin-top: 0.15rem; }
	.quiet { font-style: italic; }
	.bar { height: 0.4rem; background: #eee7dc; border-radius: 0.2rem; margin-top: 0.4rem; overflow: hidden; }
	.bar span { display: block; height: 100%; background: #2f6b3a; transition: width 0.4s ease; }
	.ask { margin: 0.4rem 0 0; font-size: 0.85rem; color: #2f6b3a; font-weight: 600; }
	.btns { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-top: 0.45rem; }
	.inline { display: flex; gap: 0.3rem; align-items: center; }
	button, input { font: inherit; font-size: 0.82rem; padding: 0.3rem 0.6rem; border-radius: 0.45rem; }
	button { border: none; background: #2f6b3a; color: #fbf8f3; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid #c9c2b6; }
	input { border: 1px solid #c9c2b6; }
	details { font-size: 0.85rem; }
	summary { cursor: pointer; color: #4a5468; }
	.edit { display: grid; gap: 0.5rem; margin-top: 0.5rem; }
	.edit button:first-child { background: #1f2a44; }
</style>
