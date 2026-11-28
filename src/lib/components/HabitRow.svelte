<script lang="ts">
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { RATINGS } from '#lib/habit-library.ts';

	interface Props {
		habit: { id: string; name: string };
		/** Today's rating, or null when not ticked yet. */
		rating: number | null;
	}
	let { habit, rating }: Props = $props();

	// Shown straight away while it saves.
	let pending = $state<number | null | undefined>(undefined);
	const shown = $derived(pending === undefined ? rating : pending);
	const clear = () => (pending = undefined);

	const tickWith = (r: number) => instant(() => (pending = r), clear);
	const untick = instant(() => (pending = null), clear);
</script>

<li class:done={shown !== null}>
	<span class="name">{shown !== null ? '✓ ' : ''}{habit.name}</span>
	<div class="buttons">
		{#each RATINGS as r (r.value)}
			<form method="POST" action="?/habitTick" use:enhance={tickWith(r.value)}>
				<input type="hidden" name="id" value={habit.id} />
				<input type="hidden" name="rating" value={r.value} />
				<button class:chosen={shown === r.value} aria-pressed={shown === r.value}>{r.label}</button>
			</form>
		{/each}
		{#if shown !== null}
			<form method="POST" action="?/habitUntick" use:enhance={untick}>
				<input type="hidden" name="id" value={habit.id} />
				<button class="untick">Untick</button>
			</form>
		{/if}
	</div>
</li>

<style>
	li { list-style: none; padding: 0.5rem 0; border-bottom: 1px solid #eee7dc; }
	.name { font-weight: 500; }
	li.done .name { color: #2f6b3a; }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.35rem; }
	button {
		font: inherit; font-size: 0.85rem; padding: 0.3rem 0.65rem; border-radius: 1rem;
		border: 1px solid #c9c2b6; background: none; color: inherit; cursor: pointer;
	}
	button.chosen { background: #2f6b3a; border-color: #2f6b3a; color: #fbf8f3; }
	button.untick { border: none; text-decoration: underline; color: #4a5468; }
</style>
