<script lang="ts">
	// Workouts (batch H-0; on the Workout tab since batch Q-1): this week against your targets, a quick
	// "log a workout" (it ticks the linked habit too), and the targets themselves.
	import { enhance } from '$app/forms';
	import Fold from './Fold.svelte';
	import WheelPicker from './WheelPicker.svelte';
	import { WORKOUT_TYPES, countByType, weekLine, workoutLabel } from '#lib/workouts.ts';
	import { duration } from '#lib/load-check.ts';
	import { shortDate } from '#lib/days.ts';
	import { keepForm, saveForm, addForm } from '#lib/forms.ts';

	interface Props {
		today: string;
		week: { from: string; to: string };
		targets: { type: string; per_week: number; habit_id: string | null }[];
		workouts: { id: string; day: string; type: string; minutes: number | null; note: string }[];
		linkable: { id: string; name: string }[];
	}
	let { today, week, targets, workouts, linkable }: Props = $props();

	const counts = $derived(countByType(workouts, week.from, week.to));
	const line = $derived(weekLine(counts, targets));
	const target = (type: string) => targets.find((t) => t.type === type);
</script>

<Fold key="habits-workouts" title="Workouts" note={line ? `// ${line}` : ''}>
	{#if line}<p class="week">This week: <strong>{line}</strong></p>{:else}<p class="small">Set weekly targets below to see the week at a glance.</p>{/if}

	<form method="POST" action="?/logWorkout" use:enhance={addForm} class="log">
		<label><span class="label">Type</span>
			<select name="type">{#each WORKOUT_TYPES as t (t.value)}<option value={t.value}>{t.label}</option>{/each}</select>
		</label>
		<label><span class="label">Day</span><input type="date" name="day" value={today} max={today} /></label>
		<div class="mins"><WheelPicker name="minutes" mode="duration" value={null} placeholder={45} label="Minutes" maxHours={5} /></div>
		<label class="wide"><span class="label">Note (optional)</span><input name="note" maxlength="300" placeholder="e.g. Legs: squat 80 kg × 5" /></label>
		<button class="primary">Log workout</button>
	</form>

	{#if workouts.length}
		<ul class="recent">
			{#each workouts.slice(0, 10) as w (w.id)}
				<li>
					<span>{shortDate(w.day)} · <strong>{workoutLabel(w.type)}</strong>{w.minutes ? ` · ${duration(w.minutes)}` : ''}{#if w.note}<span class="small">&nbsp;· {w.note}</span>{/if}</span>
					<form method="POST" action="?/removeWorkout" use:enhance={keepForm}>
						<input type="hidden" name="id" value={w.id} />
						<button class="x" aria-label="Remove this workout" onclick={(e) => { if (!confirm('Remove this workout? (A habit it ticked stays ticked.)')) e.preventDefault(); }}>✕</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}

	<details class="targets">
		<summary>Weekly targets</summary>
		<p class="small">How many a week, and which habit a workout ticks (so it counts towards the day). Leave the number blank for no target.</p>
		{#each WORKOUT_TYPES as t (t.value)}
			{@const cur = target(t.value)}
			<form method="POST" action="?/saveTarget" use:enhance={saveForm} class="target">
				<input type="hidden" name="type" value={t.value} />
				<span class="tname">{t.label}</span>
				<input name="per_week" value={cur?.per_week ?? ''} inputmode="numeric" placeholder="–" aria-label="{t.label} per week" class="num" />
				<span class="small">a week, ticks</span>
				<select name="habit_id" aria-label="{t.label} ticks this habit">
					<option value="">no habit</option>
					{#each linkable as h (h.id)}<option value={h.id} selected={cur?.habit_id === h.id}>{h.name}</option>{/each}
				</select>
				<button class="quiet">Save</button>
			</form>
		{/each}
	</details>
</Fold>

<style>
	.small { font-size: 0.85rem; color: var(--muted); }
	.label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 0.2rem; }
	.week { margin: 0 0 0.6rem; }
	input, select { box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	button { font: inherit; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; cursor: pointer; }
	.primary { border: none; background: var(--accent); color: var(--on-accent); justify-self: start; }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.x { background: none; border: none; color: var(--muted); }
	.log { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; align-items: end; }
	.log .wide, .log .mins { grid-column: 1 / -1; }
	.log select, .log input { width: 100%; }
	.recent { list-style: none; padding: 0; margin: 0.8rem 0 0; }
	.recent li { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.3rem 0; border-bottom: 1px solid var(--line); }
	.targets { margin-top: 0.9rem; }
	.targets summary { cursor: pointer; font-weight: 600; }
	.target { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; padding: 0.3rem 0; }
	.tname { width: 5.5rem; font-weight: 600; }
	.num { width: 3.5rem; text-align: center; }
	.target select { flex: 1 1 8rem; }
</style>
