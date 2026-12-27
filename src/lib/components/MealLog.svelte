<script lang="ts">
	// Today's meals (batch H-0), used on the Food screen and in the nightly review.
	// Tap one of four grades (batch L-1), then nudge the slider (50 is the healthy line). No calories.
	// The page it sits on provides the ?/saveMeal and ?/clearMeal actions.
	// Batch Z-3: each meal is one row of four and stays that way once logged: the one you picked is
	// lit. Tap another to change it (your note stays), or the lit one for the slider, note and clear.
	import { enhance } from '$app/forms';
	import { GRADES, MEAL_SLOTS, gradeOf } from '#lib/food.ts';
	import { keepForm, saveForm } from '#lib/forms.ts';

	interface Props {
		day: string;
		meals: { day: string; slot: string; score: number; note: string }[];
	}
	let { day, meals }: Props = $props();

	const mealOn = (slot: string) => meals.find((m) => m.day === day && m.slot === slot);
	let nudged = $state<Record<string, number | undefined>>({});
	/** The meal whose slider and note are showing. */
	let tuning = $state('');
	const best = [...GRADES].reverse();
</script>

<div class="meals">
{#each MEAL_SLOTS as s (s.value)}
	{@const m = mealOn(s.value)}
	<div class="meal">
		<span class="slot">{s.label}</span>
		<form method="POST" action="?/saveMeal" use:enhance={saveForm} class="taps" onsubmit={() => (nudged[s.value] = undefined)}>
			<input type="hidden" name="day" value={day} />
			<input type="hidden" name="slot" value={s.value} />
			<input type="hidden" name="note" value={m?.note ?? ''} />
			{#each best as g (g.value)}
				{@const picked = !!m && gradeOf(m.score).value === g.value}
				{#if picked}
					<button type="button" class="grade g-{g.value} on" aria-expanded={tuning === s.value} title="Fine-tune it, add a note or clear it" aria-label="{s.label}: {g.label}, {m.score} of 100. Fine-tune, note or clear" onclick={() => (tuning = tuning === s.value ? '' : s.value)}><i aria-hidden="true"></i>{g.label}</button>
				{:else}
					<button name="score" value={g.tap} class="grade g-{g.value}" aria-label="{s.label}: {g.label}"><i aria-hidden="true"></i>{g.label}</button>
				{/if}
			{/each}
		</form>
		{#if m && tuning !== s.value && m.note}<span class="said">{m.note}</span>{/if}
		{#if m && tuning === s.value}
			{@const score = nudged[s.value] ?? m.score}
			<div class="tune">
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
					<button class="x" title="Clear {s.label}" aria-label="Clear {s.label}">✕</button>
				</form>
			</div>
		{/if}
	</div>
{/each}
</div>

<style>
	.meals { container-type: inline-size; }
	.meal { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); align-items: center; gap: 0.3rem 0.5rem; padding: 0.35rem 0; }
	.slot { font-weight: 600; }
	.taps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
	/* The lit button is the "saved"; words show here only when a save didn't work. */
	.taps:global([data-said]:not([data-said-bad]))::after { content: none; }
	.taps:global([data-said-bad])::after { grid-column: 1 / -1; padding: 0.2rem 0.4rem; }
	.grade { display: flex; align-items: center; justify-content: center; gap: 0.3rem; min-width: 0; padding: 0 0.2rem; border: 0; border-left: 1px solid var(--line); border-radius: 0; background: none; color: var(--muted); font-size: var(--t-small); line-height: 1.1; }
	.grade:first-of-type { border-left: 0; }
	.grade i { flex: none; width: 0.5rem; height: 0.5rem; opacity: 0.7; }
	/* Only the one you picked is lit: a wash, a line along its foot, and bold. */
	.grade.on { background: var(--pick-bg); color: var(--pick-ink); font-weight: 800; box-shadow: inset 0 -2px 0 var(--pick-line); }
	.grade.on i { opacity: 1; }
	.grade:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
	/* Each grade's own small square, beside its word. */
	.g-very { --g: var(--accent); }
	.g-healthy { --g: color-mix(in srgb, var(--accent) 50%, var(--muted)); }
	.g-unhealthy { --g: var(--hot); }
	.g-junk { --g: var(--danger); }
	.grade i { background: var(--g); }
	.said { grid-column: 2; font-size: var(--t-small); color: var(--muted); overflow-wrap: anywhere; }
	.tune { grid-column: 1 / -1; display: flex; align-items: center; gap: 0.5rem; padding: 0.35rem 0.6rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.x { min-height: var(--ctl-sm); min-width: var(--ctl-sm); padding: 0 0.4rem; border: none; background: none; color: var(--muted); }
	.logged { display: flex; gap: 0.5rem; align-items: center; flex: 1; min-width: 0; flex-wrap: wrap; }
	.slider { display: grid; gap: 0.15rem; flex: 1 1 10rem; font-size: var(--t-small); }
	.slider input { width: 100%; accent-color: var(--accent); }
	.t-very { color: var(--accent-text); font-weight: 700; }
	.t-healthy { color: var(--accent-text); }
	.t-unhealthy { color: var(--hot-text); }
	.t-junk { color: var(--danger); font-weight: 700; }
	input[name='note'] { flex: 1 1 8rem; min-width: 0; }
	/* In a narrow card (a phone, a small laptop's column) the meal's name sits above its row. */
	@container (max-width: 24rem) {
		.meal { grid-template-columns: minmax(0, 1fr); }
		.said { grid-column: 1; }
	}
</style>
