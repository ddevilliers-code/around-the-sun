<script lang="ts">
	// The fields for adding or editing a habit. Used inside a <form>.
	import WheelSelect from './WheelSelect.svelte';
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
	<div class="field"><span>Category</span><WheelSelect name="category_id" label="Category" value={habit?.category_id ?? ''} options={[{ value: '', label: 'Pick…' }, ...categories.filter((c) => !c.hidden || c.id === habit?.category_id).map((c) => ({ value: c.id, label: c.name }))]} /></div>
	<div class="field"><span>Routine</span><WheelSelect name="routine" label="Routine" value={habit?.routine ?? 'morning'} options={routines.map((r) => ({ value: r.value, label: r.label }))} /></div>
</div>
<div class="row">
	<div class="field"><span>How often</span><WheelSelect name="repeat_kind" label="How often" bind:value={kind} options={[{ value: 'daily', label: 'Daily' }, { value: 'times_per_week', label: 'Times a week (any days)' }, { value: 'days', label: 'Specific days' }]} /></div>
	{#if kind === 'times_per_week'}
		<label>
			Times a week
			<input type="number" name="times_per_week" min="1" max="6" value={habit?.times_per_week ?? 3} required />
		</label>
	{/if}
	<div class="field"><span>Goal</span><WheelSelect name="goal_id" label="Goal" value={habit?.goal_id ?? ''} options={[{ value: '', label: 'None' }, ...goals.map((g) => ({ value: g.id, label: g.title }))]} /></div>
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
	label, .field { display: grid; gap: 0.2rem; font-size: 0.9rem; min-width: 0; }
	.row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
	fieldset { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.6rem; font-size: 0.9rem; }
	legend { padding: 0; margin-bottom: 0.25rem; }
	.day { display: flex; gap: 0.25rem; align-items: center; }
	input { font: inherit; padding: 0.4rem 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); }
	input[type='number'] { width: 6rem; }
</style>
