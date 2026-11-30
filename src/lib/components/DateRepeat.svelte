<script lang="ts">
	// The date quick tool's fields (batch D-2): due date plus "Repeats", side by side.
	// Used inside a <form> that posts `update` (due_date, repeat_kind, repeat_days).
	import { TASK_REPEATS, WEEKDAYS, weekday } from '#lib/recurrence.ts';
	import WheelSelect from './WheelSelect.svelte';

	interface Props {
		due: string | null;
		repeatKind?: string | null;
		repeatDays?: number[] | null;
	}
	let { due, repeatKind = null, repeatDays = null }: Props = $props();

	// svelte-ignore state_referenced_locally
	let date = $state(due ?? '');
	// svelte-ignore state_referenced_locally
	let kind = $state(repeatKind ?? '');
	const pickDays = $derived(repeatDays?.length ? repeatDays : date ? [weekday(date)] : []);
</script>

<div class="dr">
	<label>Due date <input type="date" name="due_date" bind:value={date} /></label>
	<div class="rep">
		<span>Repeats</span>
		<WheelSelect name="repeat_kind" label="Repeats" bind:value={kind} options={[{ value: '', label: 'Doesn’t repeat' }, ...TASK_REPEATS.map((r) => ({ value: r.value, label: r.label }))]} />
	</div>
	{#if kind === 'days'}
		<fieldset class="days">
			{#each WEEKDAYS as d (d.value)}
				<label class="day"><input type="checkbox" name="repeat_days" value={d.value} checked={pickDays.includes(d.value)} /> {d.short}</label>
			{/each}
		</fieldset>
	{/if}
	{#if kind && !date}<p class="hint">No date yet: it will start today.</p>{/if}
</div>

<style>
	.dr { display: grid; gap: 0.4rem; width: 100%; }
	label, .rep { display: grid; gap: 0.15rem; font-size: 0.75rem; color: var(--muted); }
	input[type='date'] { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); color: var(--text); max-width: 12rem; }
	.days { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.day { display: flex; gap: 0.2rem; align-items: center; font-size: 0.8rem; color: var(--text); }
	.hint { margin: 0; font-size: 0.75rem; color: var(--muted); }
</style>
