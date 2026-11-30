<script lang="ts">
	// One habit tap box: tap to tick it done (fills in the accent colour), tap again to untick.
	// Saves straight away; the box shows the change before the save finishes.
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { doneLabel, toggleDone } from '#lib/habit-levels.ts';

	interface Props {
		habit: { id: string; name: string };
		/** Today's tick (any rating = done), or null when not ticked yet. */
		rating: number | null;
	}
	let { habit, rating }: Props = $props();

	let pending = $state<number | null | undefined>(undefined);
	const shown = $derived(pending === undefined ? rating : pending);
	const next = $derived(toggleDone(shown));
	const label = $derived(`${habit.name}: ${doneLabel(shown).toLowerCase()}. Tap to ${shown ? 'untick' : 'tick done'}`);
	const save = $derived(instant(() => (pending = next), () => (pending = undefined)));
</script>

<form method="POST" action={next === null ? '?/habitUntick' : '?/habitTick'} use:enhance={save} class="tap">
	<input type="hidden" name="id" value={habit.id} />
	{#if next !== null}<input type="hidden" name="rating" value={next} />{/if}
	<button class="box" class:done={!!shown} title={label} aria-label={label} aria-pressed={!!shown}>{shown ? '✓' : ''}</button>
	<span class="name" aria-hidden="true">{habit.name}</span>
</form>

<style>
	.tap { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; width: 4.2rem; }
	.box {
		position: relative; width: 1.9rem; height: 1.9rem; padding: 0; overflow: hidden; cursor: pointer;
		border: 2px solid var(--muted); border-radius: var(--radius); background: none;
	}
	.box:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	.box.done { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
	.name {
		font-size: 0.7rem; line-height: 1.15; color: var(--muted); text-align: center; width: 100%;
		overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere;
	}
</style>
