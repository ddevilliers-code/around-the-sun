<script lang="ts">
	// Fields for adding or editing an event. Used inside a <form>.
	import WheelPicker from './WheelPicker.svelte';
	import WheelSelect from './WheelSelect.svelte';
	interface Props {
		categories: { id: string; name: string; hidden?: boolean }[];
		day: string;
		event?: { title: string; category_id: string; day: string; starts: string; ends: string };
	}
	let { categories, day, event }: Props = $props();
</script>

<label>Title <input name="title" value={event?.title ?? ''} maxlength="120" required /></label>
<div class="row">
	<div class="field"><span>Category</span><WheelSelect name="category_id" label="Category" value={event?.category_id ?? ''} options={[{ value: '', label: 'Pick…' }, ...categories.filter((c) => !c.hidden || c.id === event?.category_id).map((c) => ({ value: c.id, label: c.name }))]} /></div>
	<label>Date <input type="date" name="day" value={event?.day ?? day} required /></label>
</div>
<div class="row">
	<div class="field"><span>Starts</span><WheelPicker name="starts" mode="time" value={event?.starts ?? '09:00'} label="Starts" /></div>
	<div class="field"><span>Ends</span><WheelPicker name="ends" mode="time" value={event?.ends ?? '10:00'} label="Ends" /></div>
</div>

<style>
	label, .field { display: grid; gap: 0.2rem; font-size: 0.85rem; min-width: 0; flex: 1 1 7rem; }
	.field { justify-items: start; }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	input { width: 100%; box-sizing: border-box; min-width: 0; font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
</style>
