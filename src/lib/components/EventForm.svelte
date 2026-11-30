<script lang="ts">
	// Fields for adding or editing an event. Used inside a <form>.
	import WheelPicker from './WheelPicker.svelte';
	import WheelSelect from './WheelSelect.svelte';
	import FoldField from './FoldField.svelte';
	interface Props {
		categories: { id: string; name: string; hidden?: boolean }[];
		day: string;
		event?: { title: string; category_id: string; day: string; starts: string; ends: string };
	}
	let { categories, day, event }: Props = $props();
	// Words for each folded line (filled in by the wheels).
	let f0 = $state('');
	let f1 = $state('');
</script>

<label>Title <input name="title" value={event?.title ?? ''} maxlength="120" required /></label>
<div class="row">
	<label>
		Category
		<select name="category_id" required>
			<option value="" disabled selected={!event}>Pick…</option>
			{#each categories.filter((c) => !c.hidden || c.id === event?.category_id) as c (c.id)}
				<option value={c.id} selected={c.id === event?.category_id}>{c.name}</option>
			{/each}
		</select>
	</label>
	<label>Date <input type="date" name="day" value={event?.day ?? day} required /></label>
</div>
<div class="row">
	<FoldField label="Starts" summary={f0}><WheelPicker name="starts" mode="time" value={event?.starts ?? '09:00'} label="Starts" bind:display={f0} /></FoldField>
	<FoldField label="Ends" summary={f1}><WheelPicker name="ends" mode="time" value={event?.ends ?? '10:00'} label="Ends" bind:display={f1} /></FoldField>
</div>

<style>
	label { display: grid; gap: 0.2rem; font-size: 0.85rem; min-width: 0; flex: 1 1 7rem; }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	input, select { width: 100%; box-sizing: border-box; min-width: 0; font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
</style>
