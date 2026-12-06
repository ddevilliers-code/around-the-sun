<script lang="ts">
	// The one edit box for a task (title, category, rank, due date, goal, time needed,
	// how many, repeats) plus its timed runs. Used on Today and on the Plan screen.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { RANKS } from '#lib/ranking.ts';
	import { pickable, type Category } from '#lib/categories.ts';
	import { TASK_REPEAT_CHOICES, WEEKDAYS } from '#lib/recurrence.ts';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import WheelPicker from './WheelPicker.svelte';
	import WheelSelect from './WheelSelect.svelte';
	import RepeatCustom from './RepeatCustom.svelte';
	import FoldField from './FoldField.svelte';
	import { ROUTINES } from '#lib/habit-library.ts';
	import { ENERGIES } from '#lib/focus-helpers.ts';
	import BreakDown from './BreakDown.svelte';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			repeat_kind?: string | null;
			repeat_days?: number[] | null;
			repeat_every?: number | null;
			repeat_unit?: string | null;
			repeat_after_done?: boolean | null;
			estimate_minutes?: number | null;
			goal_id?: string | null;
			quantity?: number | null;
			runs?: { id: string; minutes: number; check: boolean }[];
			energy?: string | null;
			waiting_on?: string;
			show_early_days?: number;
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
	// Words for each folded line (filled in by the wheels).
	let timeText = $state('');
	let rankText = $state('');
	let goalText = $state('');
	let repeatText = $state('');
	// "Make this a habit" (batch D-1): only happens when you press "Create habit".
	let habitOpen = $state(false);
	let habitHow = $state<'daily' | 'days'>('daily');
	let routineText = $state('');
	let allowText = $state('');
	let breakOpen = $state(false);
	const closeOnSuccess: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') onclose();
	};
</script>

<form method="POST" action="?{query}/update" class="edit" class:narrow use:enhance={submit}>
	<input type="hidden" name="id" value={task.id} />
	<label class="wide">Title <input name="title" value={task.title} maxlength="200" required /></label>
	<div class="wide">
		<FoldField label="Time needed" summary={timeText}>
			<WheelPicker name="estimate_minutes" mode="duration" value={task.estimate_minutes ?? null} label="Time needed" bind:display={timeText} />
		</FoldField>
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
	<label>Due date <input type="date" name="due_date" value={task.due_date ?? ''} /></label>
	<div class="wide">
		<FoldField label="Rank" summary={rankText}>
			<WheelSelect name="rank" label="Rank" value={task.rank ?? RANKS[1].value} options={RANKS.map((r) => ({ value: r.value, label: r.label }))} bind:display={rankText} />
		</FoldField>
	</div>
	<div class="wide">
		<FoldField label="Goal" summary={goalText}>
			<WheelSelect name="goal_id" label="Goal" value={task.goal_id ?? ''} options={[{ value: '', label: 'None' }, ...goals.map((g) => ({ value: g.id, label: g.title }))]} bind:display={goalText} />
		</FoldField>
	</div>
	<label>
		How many (e.g. 10 emails)
		<input type="number" name="quantity" min="1" max="10000" value={task.quantity ?? ''} placeholder="1" />
	</label>
	<!-- Batch L-1: energy tag, and "waiting on someone" (off Today until it's cleared). -->
	<label>
		Energy
		<select name="energy">
			<option value="" selected={!task.energy}>Not tagged</option>
			{#each ENERGIES as e (e.value)}<option value={e.value} selected={task.energy === e.value}>{e.label}</option>{/each}
		</select>
	</label>
	<label>
		Waiting on (name)
		<input name="waiting_on" maxlength="80" value={task.waiting_on ?? ''} placeholder="Nobody" autocomplete="off" />
	</label>
	<div class="wide">
		<FoldField label="Repeats" summary={repeatText}>
			<WheelSelect name="repeat_kind" label="Repeats" bind:value={repeatKind} options={TASK_REPEAT_CHOICES} bind:display={repeatText} />
			{#if repeatKind === 'days'}
				<fieldset class="days">
					{#each WEEKDAYS as d (d.value)}
						<label class="day">
							<input type="checkbox" name="repeat_days" value={d.value} checked={task.repeat_days?.includes(d.value) ?? false} />
							{d.short}
						</label>
					{/each}
				</fieldset>
			{/if}
			{#if repeatKind === 'every'}
				<RepeatCustom every={task.repeat_every} unit={task.repeat_unit} afterDone={task.repeat_after_done} />
			{:else if repeatKind}
				<p class="hint">Counts from the due date (or today if there isn’t one). Ticking it done makes the next one.</p>
			{/if}
			{#if repeatKind}
				<!-- Batch L-1 (wish list 84): e.g. a script that needs filling before it runs out. -->
				<label>
					Show it on Today early (days before it’s due, 0 = on the day)
					<input type="number" name="show_early_days" min="0" max="60" value={task.show_early_days ?? 0} />
				</label>
			{/if}
		</FoldField>
	</div>
	<div class="buttons wide">
		<button>Save</button>
		<button type="button" class="plain" onclick={onclose}>Close</button>
		<button type="button" class="plain habit-btn" aria-expanded={habitOpen} onclick={() => (habitOpen = !habitOpen)}>Make this a habit…</button>
		<button type="button" class="plain" aria-expanded={breakOpen} onclick={() => (breakOpen = !breakOpen)}>Break it down…</button>
	</div>
</form>
<!-- Batch L-1: Someday (out of the way, Undo brings it back). -->
<form method="POST" action="?{query}/someday" use:enhance={closeOnSuccess} class="edit tools" class:narrow>
	<input type="hidden" name="id" value={task.id} />
	<div class="buttons wide"><button class="plain">Move to Someday</button></div>
</form>
{#if breakOpen}
	<BreakDown id={task.id} title={task.title} {query} {narrow} onclose={() => (breakOpen = false)} />
{/if}
{#if habitOpen}
	<form method="POST" action="?{query}/taskToHabit" use:enhance={closeOnSuccess} class="edit habit" class:narrow>
		<input type="hidden" name="id" value={task.id} />
		<p class="hint wide">Turns “{task.title}” into a habit (same name and category). The task leaves the Dump; Undo brings it back.</p>
		<div class="wide">
			<FoldField label="Routine" summary={routineText} open>
				<WheelSelect name="routine" label="Routine" value="morning" options={ROUTINES.map((r) => ({ value: r.value, label: r.label }))} bind:display={routineText} />
			</FoldField>
		</div>
		<fieldset class="days wide">
			<label class="day"><input type="radio" name="repeat_kind" value="daily" bind:group={habitHow} /> Every day</label>
			<label class="day"><input type="radio" name="repeat_kind" value="days" bind:group={habitHow} /> Specific days</label>
		</fieldset>
		{#if habitHow === 'days'}
			<fieldset class="days wide">
				{#each WEEKDAYS as d (d.value)}
					<label class="day">
						<input type="checkbox" name="repeat_days" value={d.value} checked={task.repeat_kind === 'days' ? (task.repeat_days?.includes(d.value) ?? false) : d.value <= 5} />
						{d.short}
					</label>
				{/each}
			</fieldset>
		{/if}
		<div class="wide">
			<FoldField label="Time allowance" summary={allowText}>
				<WheelPicker name="allowance_minutes" mode="duration" value={task.estimate_minutes ?? 30} label="Time allowance" bind:display={allowText} />
			</FoldField>
		</div>
		<div class="buttons wide">
			<button>Create habit</button>
			<button type="button" class="plain" onclick={() => (habitOpen = false)}>Cancel</button>
		</div>
	</form>
{/if}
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
	label { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--muted); }
	input, select { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); min-width: 0; color: var(--text); }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.buttons .habit-btn { margin-left: auto; }
	.edit.habit { border-top: 1px dashed var(--line); padding-top: 0.5rem; }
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
