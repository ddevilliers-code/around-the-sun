<script lang="ts">
	// A category pick that always works (batch N-2, Dave: "once you've categorized something, you
	// can't click down to change the category"). A real drop-down: every category, every time, the
	// current one selected, and "＋ New category…" for a name that isn't in the list yet. It
	// replaces the text boxes with a browser suggestion list, which only offered what matched the
	// text already in the box. Used inside a <form>: the choice is sent as `name`.
	// Batch X-2: a sub-category shows its path ("Subscriptions › AI tools") and sits right after
	// the category it is under. The value sent is still the category's own name: only the label
	// changes. Money's loaders send the grouping with every Money page (`catParents`).
	import { page } from '$app/state';
	import { categoryPath } from '#lib/money-plan.ts';

	interface Props {
		/** The form field's name (leave out when the value is only bound). */
		name?: string;
		value?: string;
		categories: readonly string[];
		/** What a screen reader calls it. */
		label: string;
		/** The words for "nothing chosen" (e.g. "To sort"). */
		empty?: string;
	}
	let { name, value = $bindable(''), categories, label, empty = 'No category' }: Props = $props();

	const NEW = '\u0000new';
	let adding = $state(false);
	let box = $state<HTMLInputElement>();
	const parents = $derived((page.data.catParents ?? {}) as Record<string, string>);
	const shown = (c: string) => categoryPath(c, parents);
	// The list, plus the current value if it's one of your own that isn't in the list.
	const options = $derived([...new Set([...categories, ...(value && !adding ? [value] : [])])].filter(Boolean).sort((a, b) => shown(a).localeCompare(shown(b), 'en')));

	// Once a new name is saved it's in the list: go back to the drop-down, with it selected.
	$effect(() => {
		if (adding && value && categories.includes(value) && document.activeElement !== box) adding = false;
	});

	function pick(v: string) {
		if (v === NEW) {
			adding = true;
			value = '';
			queueMicrotask(() => box?.focus());
		} else {
			adding = false;
			value = v;
		}
	}
</script>

<span class="category-box">
	{#if name}<input type="hidden" {name} {value} />{/if}
	<select aria-label={label} value={adding ? NEW : value} onchange={(e) => pick(e.currentTarget.value)}>
		<option value="">{empty}</option>
		{#each options as c (c)}<option value={c}>{shown(c)}</option>{/each}
		<option value={NEW}>＋ New category…</option>
	</select>
	{#if adding}
		<input bind:this={box} bind:value maxlength="40" placeholder="New category name" aria-label="New category name for {label}" />
		<button type="button" class="back" onclick={() => pick('')} aria-label="Back to the list">×</button>
	{/if}
</span>

<style>
	.category-box { display: inline-flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; min-width: 0; max-width: 100%; }
	/* The same box as the fields around it: a page's own styles don't reach inside this part. */
	select { font: inherit; max-width: 100%; min-width: 9rem; min-height: var(--ctl); box-sizing: border-box; padding: 0.4rem 0.45rem; border: 1px solid var(--line); border-radius: var(--radius); }
	input:not([type='hidden']) { font: inherit; min-width: 8rem; flex: 1; box-sizing: border-box; padding: 0.4rem 0.45rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.back { background: none; border: 1px solid var(--line); color: var(--muted); border-radius: var(--radius); min-width: 2.25rem; min-height: 2.25rem; cursor: pointer; font: inherit; }
</style>
