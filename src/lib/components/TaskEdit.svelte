<script lang="ts">
	// The one edit box for a task (title, category, rank, due date, goal, time needed,
	// how many, repeats) plus its timed runs. Used on Today and on the Plan screen.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { RANKS } from '#lib/ranking.ts';
	import { pickable, type Category } from '#lib/categories.ts';
	import { TASK_REPEATS, WEEKDAYS } from '#lib/recurrence.ts';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import WheelPicker from './WheelPicker.svelte';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			repeat_kind?: string | null;
			repeat_days?: number[] | null;
			estimate_minutes?: number | null;
			goal_id?: string | null;
			quantity?: number | null;
			runs?: { id: string; minutes: number; check: boolean }[];
		};
		categories: Category[];
		goals?: { id: string; title: string }[];
		/** Keeps the page's query when saving (e.g. "day=tomorrow&" on the Plan screen). */
		query?: string;
		/** What happens on save (show the change straight away, close the box). */
		submit: SubmitFunction;
		onclose: () => void;
		/** Narrow column: one field per line. */
		narrow?: boolean;
	}
	let { task, categories, goals = [], query = '', submit, onclose, narrow = false }: Props = $props();

	// Starts from the saved value; after that it follows the dropdown.
	// svelte-ignore state_referenced_locally
	let repeatKind = $state(task.repeat_kind ?? '');
	const timerForm = timerSubmit();
</script>

<form method="POST" action="?{query}/update" class="edit" class:narrow use:enhance={submit}>
	<input type="hidden" name="id" value={task.id} />
	<label class="wide">Title <input name="title" value={task.title} maxlength="200" required /></label>
	<div class="field">
		<span>Time needed</span>
		<WheelPicker name="estimate_minutes" mode="duration" value={task.estimate_minutes ?? null} label="Time needed" />
	</div>
	<label>
		Category
		<select name="category_id">
			<option value="" selected={!task.category_id}>None (back to To sort)</option>
			{#each pickable(categories, task.category_id) as c (c.id)}
				<option value={c.id} selected={c.id === task.category_id}>{c.name}</option>
			{/each}
		</select>
	</label>
	<label>
		Rank
		<select name="rank">
			{#each RANKS as r (r.value)}
				<option value={r.value} selected={r.value === task.rank}>{r.label}</option>
			{/each}
		</select>
	</label>
	<label>Due date <input type="date" name="due_date" value={task.due_date ?? ''} /></label>
	<label>
		Goal
		<select name="goal_id">
			<option value="" selected={!task.goal_id}>None</option>
			{#each goals as g (g.id)}
				<option value={g.id} selected={g.id === task.goal_id}>{g.title}</option>
			{/each}
		</select>
	</label>
	<label>
		How many (e.g. 10 emails)
		<input type="number" name="quantity" min="1" max="10000" value={task.quantity ?? ''} placeholder="1" />
	</label>
	<label>
		Repeats
		<select name="repeat_kind" bind:value={repeatKind}>
			<option value="">Doesn’t repeat</option>
			{#each TASK_REPEATS as r (r.value)}
				<option value={r.value}>{r.label}</option>
			{/each}
		</select>
	</label>
	{#if repeatKind === 'days'}
		<fieldset class="days wide">
			{#each WEEKDAYS as d (d.value)}
				<label class="day">
					<input type="checkbox" name="repeat_days" value={d.value} checked={task.repeat_days?.includes(d.value) ?? false} />
					{d.short}
				</label>
			{/each}
		</fieldset>
	{/if}
	{#if repeatKind}
		<p class="hint wide">Counts from the due date (or today if there isn’t one). Ticking it done makes the next one.</p>
	{/if}
	<div class="buttons wide">
		<button>Save</button>
		<button type="button" class="plain" onclick={onclose}>Close</button>
	</div>
</form>
{#if task.runs?.length}
	<div class="runs" class:narrow>
		<span class="hint">Timed runs (remove any started by accident):</span>
		{#each task.runs as r (r.id)}
			<form method="POST" action="/timer?/removeRun" use:enhance={timerForm} class="run">
				<input type="hidden" name="id" value={r.id} />
				<span class:check={r.check}>{r.check ? `⚠ ${r.minutes} min · check this run` : `${r.minutes} min`}</span>
				<button class="plain x" aria-label="Remove this run">×</button>
			</form>
		{/each}
	</div>
{/if}

<style>
	.edit { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.5rem; margin: 0.5rem 0 0.25rem 1.9rem; }
	.edit.narrow { grid-template-columns: minmax(0, 1fr); margin-left: 0; }
	.wide { grid-column: 1 / -1; }
	label, .field { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--muted); }
	.field { justify-items: start; }
	input, select { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); min-width: 0; color: var(--text); }
	.buttons { display: flex; gap: 0.5rem; }
	.buttons button { font: inherit; font-size: 0.9rem; padding: 0.4rem 0.8rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.buttons button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	.days { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.day { display: flex; gap: 0.25rem; align-items: center; font-size: 0.85rem; }
	.hint { font-size: 0.8rem; color: var(--muted); margin: 0; }
	.runs { display: grid; gap: 0.25rem; margin: 0.25rem 0 0.25rem 1.9rem; }
	.runs.narrow { margin-left: 0; }
	.run { display: flex; gap: 0.5rem; align-items: center; font-size: 0.85rem; }
	.run .check { color: var(--danger); }
	button.x { background: none; border: 1px solid var(--line); border-radius: var(--radius); cursor: pointer; padding: 0 0.4rem; }
</style>
