<script lang="ts">
	// The fields for adding or editing a habit. Used inside a <form>.
	import { WEEKDAYS } from '#lib/recurrence.ts';

	interface Props {
		categories: { id: string; name: string; hidden?: boolean }[];
		routines: readonly { value: string; label: string }[];
		goals?: { id: string; title: string }[];
		habit?: {
			name: string;
			category_id: string;
			routine: string;
			repeat_kind: string;
			repeat_days: number[] | null;
			times_per_week: number | null;
			allowance_minutes: number | null;
			goal_id?: string | null;
		};
	}
	let { categories, routines, habit, goals = [] }: Props = $props();

	// Starts from the saved value; after that it follows the dropdown.
	// svelte-ignore state_referenced_locally
	let kind = $state(habit?.repeat_kind ?? 'daily');
</script>

<label>Name <input name="name" value={habit?.name ?? ''} maxlength="60" required /></label>
<div class="row">
	<label>
		Category
		<select name="category_id" required>
			<option value="" disabled selected={!habit}>Pick…</option>
			{#each categories.filter((c) => !c.hidden || c.id === habit?.category_id) as c (c.id)}
				<option value={c.id} selected={c.id === habit?.category_id}>{c.name}</option>
			{/each}
		</select>
	</label>
	<label>
		Routine
		<select name="routine">
			{#each routines as r (r.value)}
				<option value={r.value} selected={r.value === (habit?.routine ?? 'morning')}>{r.label}</option>
			{/each}
		</select>
	</label>
</div>
<div class="row">
	<label>
		How often
		<select name="repeat_kind" bind:value={kind}>
			<option value="daily">Daily</option>
			<option value="times_per_week">Times a week (any days)</option>
			<option value="days">Specific days</option>
		</select>
	</label>
	{#if kind === 'times_per_week'}
		<label>
			Times a week
			<input type="number" name="times_per_week" min="1" max="6" value={habit?.times_per_week ?? 3} required />
		</label>
	{/if}
	<label>
		Goal
		<select name="goal_id">
			<option value="" selected={!habit?.goal_id}>None</option>
			{#each goals as g (g.id)}
				<option value={g.id} selected={g.id === habit?.goal_id}>{g.title}</option>
			{/each}
		</select>
	</label>
	<label>
		Time allowance (min)
		<input type="number" name="allowance_minutes" min="1" max="600" value={habit?.allowance_minutes ?? ''} />
	</label>
</div>
{#if kind === 'days'}
	<fieldset>
		<legend>Days</legend>
		{#each WEEKDAYS as d (d.value)}
			<label class="day">
				<input type="checkbox" name="repeat_days" value={d.value} checked={habit?.repeat_days?.includes(d.value) ?? false} />
				{d.short}
			</label>
		{/each}
	</fieldset>
{/if}

<style>
	label { display: grid; gap: 0.2rem; font-size: 0.9rem; }
	.row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
	fieldset { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.6rem; font-size: 0.9rem; }
	legend { padding: 0; margin-bottom: 0.25rem; }
	.day { display: flex; gap: 0.25rem; align-items: center; }
	input, select { font: inherit; padding: 0.4rem 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); }
	input[type='number'] { width: 6rem; }
</style>
