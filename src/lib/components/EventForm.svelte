<script lang="ts">
	// Fields for adding or editing an event. Used inside a <form>.
	interface Props {
		categories: { id: string; name: string; hidden?: boolean }[];
		day: string;
		event?: { title: string; category_id: string; day: string; starts: string; ends: string };
	}
	let { categories, day, event }: Props = $props();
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
	<label>Starts <input type="time" name="starts" value={event?.starts.slice(0, 5) ?? ''} required /></label>
	<label>Ends <input type="time" name="ends" value={event?.ends.slice(0, 5) ?? ''} required /></label>
</div>

<style>
	label { display: grid; gap: 0.2rem; font-size: 0.85rem; min-width: 0; flex: 1 1 7rem; }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	input, select { width: 100%; box-sizing: border-box; min-width: 0; font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
</style>
