<script lang="ts">
	// Add or change a work block (batch C): shift / my work / hybrid; set times or just a
	// length; optionally repeating weekly, fortnightly or monthly. Used on Plan, Today's
	// neighbours and the Calendar tab.
	import { enhance } from '$app/forms';
	import { WORK_KINDS, WORK_REPEATS } from '#lib/work.ts';
	import { WEEKDAYS, weekday } from '#lib/recurrence.ts';
	import WheelPicker from './WheelPicker.svelte';
	import FoldField from './FoldField.svelte';
	import WheelSelect from './WheelSelect.svelte';

	interface Props {
		day: string;
		/** Starts from the work mode in Settings. */
		kind?: string;
		/** Editing one day's block (repeats aren't changed from here). */
		block?: { id: string; kind: string; title: string; day: string; starts: string | null; ends: string | null; minutes: number | null } | null;
		/** Keeps the page's query when saving (e.g. "day=tomorrow&"). */
		query?: string;
		onclose?: () => void;
	}
	let { day, kind = 'shift', block = null, query = '', onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	let timing = $state<'times' | 'length'>(block && !block.starts ? 'length' : 'times');
	let repeat = $state('');
	// svelte-ignore state_referenced_locally
	const thisWeekday = weekday(block?.day ?? day);
	// Words for each folded line (filled in by the wheels).
	let f0 = $state('');
	let f1 = $state('');
	let f2 = $state('');
	let f3 = $state('');
</script>

<form
	method="POST"
	action="?{query}/{block ? 'updateBlock' : 'addBlock'}"
	class="work"
	use:enhance={() => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') onclose?.();
	}}
>
	{#if block}<input type="hidden" name="id" value={block.id} />{/if}
	<fieldset class="kinds">
		<legend>Type</legend>
		{#each WORK_KINDS as k (k.value)}
			<label class="chip" title={k.hint}>
				<input type="radio" name="kind" value={k.value} checked={(block?.kind ?? kind) === k.value} />
				<span>{k.label}</span>
			</label>
		{/each}
	</fieldset>
	<div class="row">
		<label>Title <input name="title" maxlength="60" value={block?.title ?? ''} placeholder="Shift / Work" /></label>
		<label>Day <input type="date" name="day" value={block?.day ?? day} required /></label>
	</div>
	<fieldset class="kinds">
		<legend>Time</legend>
		<label class="chip"><input type="radio" name="timing" value="times" bind:group={timing} /><span>Set times</span></label>
		<label class="chip"><input type="radio" name="timing" value="length" bind:group={timing} /><span>Just a length</span></label>
	</fieldset>
	{#if timing === 'times'}
		<div class="row">
			<FoldField label="From" summary={f0}><WheelPicker name="starts" mode="time" value={block?.starts ?? '09:00'} label="From" bind:display={f0} /></FoldField>
			<FoldField label="To" summary={f1}><WheelPicker name="ends" mode="time" value={block?.ends ?? '17:00'} label="To" bind:display={f1} /></FoldField>
		</div>
	{:else}
		<div class="row">
			<FoldField label="How long" summary={f2}><WheelPicker name="mins" mode="duration" value={block?.minutes ?? 180} label="How long" bind:display={f2} /></FoldField>
		</div>
	{/if}
	{#if !block}
		<FoldField label="Repeat" summary={f3}><WheelSelect name="repeat" label="Repeat" bind:value={repeat} options={[{ value: '', label: 'Doesn’t repeat' }, ...WORK_REPEATS.map((r) => ({ value: r.value, label: r.label }))]} bind:display={f3} /></FoldField>
		{#if repeat === 'weekly' || repeat === 'fortnightly'}
			<fieldset class="days">
				<legend>On</legend>
				{#each WEEKDAYS as d (d.value)}
					<label class="day"><input type="checkbox" name="weekdays" value={d.value} checked={d.value === thisWeekday} /> {d.short}</label>
				{/each}
			</fieldset>
		{/if}
		{#if repeat}
			<label>Until (optional) <input type="date" name="until" /></label>
		{/if}
	{/if}
	<div class="buttons">
		<button>{block ? 'Save' : 'Add work'}</button>
		{#if onclose}<button type="button" class="plain" onclick={onclose}>Close</button>{/if}
	</div>
</form>

<style>
	.work { display: grid; gap: 0.5rem; margin: 0.4rem 0; font-size: 0.85rem; }
	fieldset { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: center; }
	legend { font-size: 0.75rem; color: var(--muted); padding: 0; margin-bottom: 0.2rem; width: 100%; }
	.chip { position: relative; }
	.chip input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
	.chip span { display: inline-block; padding: 0.25rem 0.55rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.chip input:checked + span { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.chip input:focus-visible + span { outline: 2px solid var(--accent); }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	label { display: grid; gap: 0.15rem; font-size: 0.75rem; color: var(--muted); }
	input:not([type='radio']):not([type='checkbox']) { font: inherit; font-size: 0.85rem; padding: 0.3rem 0.45rem; border-radius: var(--radius); border: 1px solid var(--line); color: var(--text); min-width: 0; }
	.days .day { display: flex; gap: 0.2rem; align-items: center; font-size: 0.8rem; color: var(--text); }
	.buttons { display: flex; gap: 0.5rem; }
	button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.8rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
</style>
