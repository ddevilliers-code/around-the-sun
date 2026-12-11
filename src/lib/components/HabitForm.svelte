<script lang="ts">
	// The fields for adding or editing a habit. Used inside a <form>.
	import WheelSelect from './WheelSelect.svelte';
	import FoldField from './FoldField.svelte';
	import { WEEKDAYS, WEEKDAY_NAMES } from '#lib/recurrence.ts';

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
			at_time?: string | null;
			month_day?: number | null;
			goal_id?: string | null;
		};
	}
	let { categories, routines, habit, goals = [] }: Props = $props();

	// Starts from the saved value; after that it follows the dropdown.
	// svelte-ignore state_referenced_locally
	// Batch P-1: "specific days" with one day shows as "Weekly (one day)".
	let kind = $state(habit?.repeat_kind === 'days' && habit.repeat_days?.length === 1 ? 'weekly' : (habit?.repeat_kind ?? 'daily'));
	// Words for each folded line (filled in by the wheels).
	let f0 = $state('');
	let f1 = $state('');
	let f2 = $state('');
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
	<FoldField label="Routine" summary={f0}><WheelSelect name="routine" label="Routine" value={habit?.routine ?? 'morning'} options={routines.map((r) => ({ value: r.value, label: r.label }))} bind:display={f0} /></FoldField>
</div>
<div class="row">
	<FoldField label="How often" summary={f1}><WheelSelect name="repeat_kind" label="How often" bind:value={kind} options={[{ value: 'daily', label: 'Daily' }, { value: 'times_per_week', label: 'Times a week (any days)' }, { value: 'days', label: 'Specific days' }, { value: 'weekly', label: 'Weekly (one day)' }, { value: 'monthly', label: 'Monthly' }]} bind:display={f1} /></FoldField>
	{#if kind === 'times_per_week'}
		<label>
			Times a week
			<input type="number" name="times_per_week" min="1" max="6" value={habit?.times_per_week ?? 3} required />
		</label>
	{/if}
	<FoldField label="Goal" summary={f2}><WheelSelect name="goal_id" label="Goal" value={habit?.goal_id ?? ''} options={[{ value: '', label: 'None' }, ...goals.map((g) => ({ value: g.id, label: g.title }))]} bind:display={f2} /></FoldField>
	{#if kind === 'weekly'}
		<label>
			Day
			<select name="week_day" required>
				{#each WEEKDAYS as d (d.value)}<option value={d.value} selected={(habit?.repeat_days?.[0] ?? 7) === d.value}>{WEEKDAY_NAMES[d.value - 1]}</option>{/each}
			</select>
		</label>
	{/if}
	{#if kind === 'monthly'}
		<label>
			Day of the month
			<input type="number" name="month_day" min="1" max="31" value={habit?.month_day ?? 1} required />
		</label>
	{/if}
	<label>
		Set time (optional)
		<input type="time" name="at_time" value={habit?.at_time?.slice(0, 5) ?? ''} />
	</label>
	<label>
		How long (min)
		<input type="number" name="allowance_minutes" min="1" max="600" value={habit?.allowance_minutes ?? ''} />
	</label>
</div>
{#if kind === 'monthly'}<p class="hint">In a shorter month, day 29, 30 or 31 means its last day.</p>{/if}
<p class="hint">With a set time, the habit sits in your day and on Plan → Scheduled as its own block. Without one it stays with its morning, midday or night routine.</p>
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
	label { display: grid; gap: 0.2rem; font-size: 0.9rem; min-width: 0; }
	.row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
	fieldset { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.6rem; font-size: 0.9rem; }
	legend { padding: 0; margin-bottom: 0.25rem; }
	.day { display: flex; gap: 0.25rem; align-items: center; }
	input, select { font: inherit; padding: 0.4rem 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); }
	input[type='number'] { width: 6rem; }
	.hint { margin: 0; font-size: 0.8rem; color: var(--muted); }
</style>
