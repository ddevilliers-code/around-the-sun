<script lang="ts">
	// Fields for adding or editing a goal. Used inside a <form>.
	import WheelSelect from './WheelSelect.svelte';
	import FoldField from './FoldField.svelte';
	import { canSitUnder, levelLabel } from '#lib/goals.ts';

	interface Props {
		categories: { id: string; name: string; hidden?: boolean }[];
		levels: readonly { value: string; label: string; defaultDate: string }[];
		parents: { id: string; title: string; level: string }[];
		goal?: { id: string; title: string; level: string; category_id: string; parent_id: string | null; target_date: string };
	}
	let { categories, levels, parents, goal }: Props = $props();

	// Starts from the saved value; after that it follows the dropdowns.
	// svelte-ignore state_referenced_locally
	let level = $state(goal?.level ?? 'month');
	// svelte-ignore state_referenced_locally
	let date = $state(goal?.target_date ?? '');
	// New goals: the date follows the level until the person picks one.
	// svelte-ignore state_referenced_locally
	let datePicked = $state(!!goal);
	$effect(() => {
		if (!datePicked) date = levels.find((l) => l.value === level)?.defaultDate ?? '';
	});

	const possibleParents = $derived(parents.filter((p) => p.id !== goal?.id && canSitUnder(level, p.level)));
	// Words for each folded line (filled in by the wheels).
	let f0 = $state('');
	let f1 = $state('');
</script>

<label>Goal <input name="title" value={goal?.title ?? ''} maxlength="120" required /></label>
<div class="row">
	<FoldField label="Level" summary={f0}><WheelSelect name="level" label="Level" bind:value={level} options={levels.map((l) => ({ value: l.value, label: l.label }))} bind:display={f0} /></FoldField>
	<label>By <input type="date" name="target_date" bind:value={date} oninput={() => (datePicked = true)} required /></label>
</div>
<div class="row">
	<label>
		Category
		<select name="category_id" required>
			<option value="" disabled selected={!goal}>Pick…</option>
			{#each categories.filter((c) => !c.hidden || c.id === goal?.category_id) as c (c.id)}
				<option value={c.id} selected={c.id === goal?.category_id}>{c.name}</option>
			{/each}
		</select>
	</label>
	<FoldField label="Part of a bigger goal" summary={f1}><WheelSelect name="parent_id" label="Sits under" value={goal?.parent_id ?? ''} options={[{ value: '', label: 'None (stands alone)' }, ...possibleParents.map((x) => ({ value: x.id, label: `${x.title} (${levelLabel(x.level)})` }))]} bind:display={f1} /></FoldField>
</div>

<style>
	label { display: grid; gap: 0.2rem; font-size: 0.85rem; min-width: 0; flex: 1 1 9rem; }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	input, select { width: 100%; box-sizing: border-box; min-width: 0; font: inherit; font-size: 0.9rem; padding: 0.4rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
</style>
