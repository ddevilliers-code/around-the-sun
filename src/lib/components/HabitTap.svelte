<script lang="ts">
	// One habit tap box: tap to mark it done (it lights up, fills or ticks: your look's Done mark), tap again to untick.
	// Saves straight away; the box shows the change before the save finishes.
	import { enhance } from '$app/forms';
	import Mark from './Mark.svelte';
	import { instant } from '#lib/optimistic.ts';
	import { doneLabel, toggleDone } from '#lib/habit-levels.ts';

	interface Props {
		habit: { id: string; name: string };
		/** Today's tick (any rating = done), or null when not ticked yet. */
		rating: number | null;
		/** Skipped today (batch T-1). Tapping it marks it done after all. */
		skipped?: boolean;
		/** Batch Z-2: as a line in a list (the mark, then the name beside it) instead of a box. */
		row?: boolean;
	}
	let { habit, rating, skipped = false, row = false }: Props = $props();

	let pending = $state<number | null | undefined>(undefined);
	const shown = $derived(pending === undefined ? rating : pending);
	const next = $derived(toggleDone(shown));
	const label = $derived(`${habit.name}: ${skipped && !shown ? 'skipped' : doneLabel(shown).toLowerCase()}. Tap to ${shown ? 'untick' : 'tick done'}`);
	const save = $derived(instant(() => (pending = next), () => (pending = undefined)));
</script>

<form method="POST" action={next === null ? '?/habitUntick' : '?/habitTick'} use:enhance={save} class="tap" class:row>
	<input type="hidden" name="id" value={habit.id} />
	{#if next !== null}<input type="hidden" name="rating" value={next} />{/if}
	<Mark on={!!shown} {skipped} {label} title={label} big={!row} />
	<span class="name" class:done={!!shown} aria-hidden="true">{habit.name}</span>
</form>

<style>
	.tap { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; width: 4.2rem; }
	.name {
		font-size: var(--t-small); line-height: 1.15; color: var(--muted); text-align: center; width: 100%;
		overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere;
	}
	.tap.row { flex-direction: row; gap: 0.55rem; width: auto; flex: 1; min-width: 0; }
	.tap.row .name { display: block; font-size: var(--t-body); color: var(--text); text-align: left; white-space: nowrap; text-overflow: ellipsis; }
	.tap.row .name.done { color: var(--muted); }
</style>
