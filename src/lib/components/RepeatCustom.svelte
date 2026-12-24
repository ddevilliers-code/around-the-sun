<script lang="ts">
	// The "Custom…" repeat (batch I-0): every N days / weeks / months, counted from the
	// day you tick it (the default) or on a fixed schedule from the start date.
	// Used inside a form that posts `update` (repeat_every, repeat_unit, repeat_from).
	import { REPEAT_UNITS } from '#lib/recurrence.ts';
	import WheelSelect from './WheelSelect.svelte';

	interface Props {
		every?: number | null;
		unit?: string | null;
		afterDone?: boolean | null;
	}
	let { every = null, unit = null, afterDone = null }: Props = $props();

	// svelte-ignore state_referenced_locally
	let n = $state(String(every ?? 2));
	// svelte-ignore state_referenced_locally
	let u = $state(unit ?? 'week');
	// svelte-ignore state_referenced_locally
	let from = $state(afterDone === false ? 'fixed' : 'after');
	const max = $derived(REPEAT_UNITS.find((x) => x.value === u)?.max ?? 365);
	const unitWord = $derived(Number(n) === 1 ? u : `${u}s`);
	const numbers = $derived(Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })));
	// Switching to a unit with fewer choices (e.g. 60 days → months) keeps the number in range
	// (before the number wheel is redrawn for the new unit).
	$effect.pre(() => {
		if (Number(n) > max) n = String(max);
	});
</script>

<div class="custom">
	<span class="lbl">Every</span>
	<div class="wheels">
		{#key max}<WheelSelect name="repeat_every" label="How many" bind:value={n} options={numbers} />{/key}
		<WheelSelect name="repeat_unit" label="Days, weeks or months" bind:value={u} options={REPEAT_UNITS.map((x) => ({ value: x.value, label: x.label }))} />
	</div>
	<fieldset class="from">
		<label><input type="radio" name="repeat_from" value="after" bind:group={from} /> after I tick it</label>
		<label><input type="radio" name="repeat_from" value="fixed" bind:group={from} /> on a fixed schedule</label>
	</fieldset>
	<p class="hint">
		{#if from === 'after'}The next one is due {n} {unitWord} after the day you tick it, early or late.
		{:else}Every {n} {unitWord} from the due date, whenever you tick it.{/if}
	</p>
</div>

<style>
	.custom { display: grid; gap: 0.35rem; }
	.lbl { font-size: var(--t-small); color: var(--muted); }
	.wheels { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; max-width: 18rem; }
	.from { border: none; padding: 0; margin: 0; display: grid; gap: 0.25rem; }
	.from label { display: flex; gap: 0.4rem; align-items: center; min-height: 32px; font-size: var(--t-body); color: var(--text); }
	.hint { margin: 0; font-size: var(--t-small); color: var(--muted); }
</style>
