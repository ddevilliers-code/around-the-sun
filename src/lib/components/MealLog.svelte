<script lang="ts">
	// Today's meals (batch H-0), used on the Food screen and in the nightly review.
	// Tap one of four grades (batch L-1), then nudge the slider (50 is the healthy line). No calories.
	// The page it sits on provides the ?/saveMeal and ?/clearMeal actions.
	import { enhance } from '$app/forms';
	import { GRADES, MEAL_SLOTS, gradeOf } from '#lib/food.ts';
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
				{#each [...GRADES].reverse() as g (g.value)}
					<button name="score" value={g.tap} class="grade g-{g.value}">{g.label}</button>
				{/each}
			</form>
		{:else}
			{@const score = nudged[s.value] ?? m.score}
			<form method="POST" action="?/saveMeal" use:enhance={saveForm} class="logged">
				<input type="hidden" name="day" value={day} />
				<input type="hidden" name="slot" value={s.value} />
				<label class="slider">
					<span class="t-{gradeOf(score).value}">{gradeOf(score).label} · {score}</span>
					<input type="range" name="score" min="0" max="100" value={m.score} oninput={(e) => (nudged[s.value] = Number(e.currentTarget.value))} aria-label="{s.label}: how healthy (0–24 junk food, 25–49 not healthy, 50–74 healthy, 75–100 very healthy)" />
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
	.grade { border: 1px solid var(--line); background: none; color: var(--text); }
	.g-very { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
	.g-healthy { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-text); }
	.g-unhealthy { background: var(--hot-soft); border-color: var(--hot); color: var(--text); }
	.g-junk { background: var(--danger-soft); border-color: var(--danger); color: var(--text); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.x { background: none; border: none; color: var(--muted); padding: 0 0.4rem; }
	.logged { display: flex; gap: 0.5rem; align-items: center; flex: 1; flex-wrap: wrap; }
	.slider { display: grid; gap: 0.15rem; flex: 1 1 10rem; font-size: 0.8rem; }
	.slider input { width: 100%; accent-color: var(--accent); }
	.t-very { color: var(--accent-text); font-weight: 700; }
	.t-healthy { color: var(--accent-text); }
	.t-unhealthy { color: var(--hot-text); }
	.t-junk { color: var(--danger); font-weight: 700; }
	input[name='note'] { flex: 1 1 8rem; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
</style>
