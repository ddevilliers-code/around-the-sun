<script lang="ts">
	// Today's meals (batch H-0), used on the Food screen and in the nightly review.
	// Tap Healthy or Not so healthy, then nudge the slider (50 is the line). No calories.
	// The page it sits on provides the ?/saveMeal and ?/clearMeal actions.
	import { enhance } from '$app/forms';
	import { MEAL_SLOTS, TAP_SCORE, isHealthy, scoreLabel } from '#lib/food.ts';
	import { keepForm, saveForm } from '#lib/forms.ts';

	interface Props {
		day: string;
		meals: { day: string; slot: string; score: number; note: string }[];
	}
	let { day, meals }: Props = $props();

	const mealOn = (slot: string) => meals.find((m) => m.day === day && m.slot === slot);
	let nudged = $state<Record<string, number>>({});
</script>

{#each MEAL_SLOTS as s (s.value)}
	{@const m = mealOn(s.value)}
	<div class="meal">
		<span class="slot">{s.label}</span>
		{#if !m}
			<form method="POST" action="?/saveMeal" use:enhance={saveForm} class="taps">
				<input type="hidden" name="day" value={day} />
				<input type="hidden" name="slot" value={s.value} />
				<button name="score" value={TAP_SCORE.healthy} class="good">Healthy</button>
				<button name="score" value={TAP_SCORE.unhealthy} class="meh">Not so healthy</button>
			</form>
		{:else}
			{@const score = nudged[s.value] ?? m.score}
			<form method="POST" action="?/saveMeal" use:enhance={saveForm} class="logged">
				<input type="hidden" name="day" value={day} />
				<input type="hidden" name="slot" value={s.value} />
				<label class="slider">
					<span class:good-text={isHealthy(score)} class:meh-text={!isHealthy(score)}>{scoreLabel(score)} · {score}</span>
					<input type="range" name="score" min="0" max="100" value={m.score} oninput={(e) => (nudged[s.value] = Number(e.currentTarget.value))} aria-label="{s.label}: how healthy (50 is the line)" />
				</label>
				<input name="note" value={m.note} maxlength="200" placeholder="Note (optional)" aria-label="{s.label} note" />
				<button class="quiet">Save</button>
			</form>
			<form method="POST" action="?/clearMeal" use:enhance={keepForm}>
				<input type="hidden" name="day" value={day} />
				<input type="hidden" name="slot" value={s.value} />
				<button class="x" aria-label="Clear {s.label}">✕</button>
			</form>
		{/if}
	</div>
{/each}

<style>
	.meal { display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem 0; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
	.slot { width: 5.5rem; font-weight: 600; }
	.taps { display: flex; gap: 0.5rem; flex-wrap: wrap; }
	button { font: inherit; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; cursor: pointer; }
	.good { background: var(--accent-soft); border: 1px solid var(--accent); color: var(--accent-text); }
	.meh { background: var(--danger-soft); border: 1px solid var(--danger); color: var(--text); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.x { background: none; border: none; color: var(--muted); padding: 0 0.4rem; }
	.logged { display: flex; gap: 0.5rem; align-items: center; flex: 1; flex-wrap: wrap; }
	.slider { display: grid; gap: 0.15rem; flex: 1 1 10rem; font-size: 0.8rem; }
	.slider input { width: 100%; accent-color: var(--accent); }
	.good-text { color: var(--accent-text); }
	.meh-text { color: var(--danger); }
	input[name='note'] { flex: 1 1 8rem; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
</style>
