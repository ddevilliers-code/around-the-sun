<script lang="ts">
	// One habit tap box (batch B). Each tap fills it another third:
	// empty → red ⅓ (bare minimum) → orange ⅔ (good) → green full (fully done) → empty.
	// Saves straight away; the box shows the change before the save finishes.
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { levelLabel, nextLevel } from '#lib/habit-levels.ts';

	interface Props {
		habit: { id: string; name: string };
		/** Today's level (1–3), or null when not ticked yet. */
		rating: number | null;
	}
	let { habit, rating }: Props = $props();

	let pending = $state<number | null | undefined>(undefined);
	const shown = $derived(pending === undefined ? rating : pending);
	const next = $derived(nextLevel(shown));
	const tone = $derived(shown === 1 ? 'low' : shown === 2 ? 'mid' : shown === 3 ? 'full' : 'none');
	const label = $derived(`${habit.name}: ${levelLabel(shown).toLowerCase()}. Tap for ${levelLabel(next).toLowerCase()}`);
	const save = $derived(instant(() => (pending = next), () => (pending = undefined)));
</script>

<form method="POST" action={next === null ? '?/habitUntick' : '?/habitTick'} use:enhance={save} class="tap">
	<input type="hidden" name="id" value={habit.id} />
	{#if next !== null}<input type="hidden" name="rating" value={next} />{/if}
	<button class="box {tone}" title={label} aria-label={label}>
		<span class="fill" style="height: {((shown ?? 0) / 3) * 100}%"></span>
	</button>
	<span class="name" aria-hidden="true">{habit.name}</span>
</form>

<style>
	.tap { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; width: 4.2rem; }
	.box {
		position: relative; width: 1.9rem; height: 1.9rem; padding: 0; overflow: hidden; cursor: pointer;
		border: 2px solid var(--muted); border-radius: var(--radius); background: none;
	}
	.box:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	.fill { position: absolute; left: 0; right: 0; bottom: 0; transition: height 0.15s ease; }
	.low { border-color: var(--rank-hi); }
	.low .fill { background: var(--rank-hi); }
	.mid { border-color: var(--level-mid); }
	.mid .fill { background: var(--level-mid); }
	.full { border-color: var(--rank-lo); }
	.full .fill { background: var(--rank-lo); }
	.name {
		font-size: 0.7rem; line-height: 1.15; color: var(--muted); text-align: center; width: 100%;
		overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere;
	}
	@media (prefers-reduced-motion: reduce) { .fill { transition: none; } }
</style>
