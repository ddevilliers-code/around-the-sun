<script lang="ts">
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { DONE_RATING } from '#lib/habit-levels.ts';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';

	interface Props {
		habit: { id: string; name: string; allowance_minutes?: number | null };
		/** Minutes timed on this habit today. */
		minutes?: number;
		/** Today's rating, or null when not ticked yet. */
		rating: number | null;
		/** Skipped today (batch T-1). */
		skipped?: boolean;
	}
	let { habit, rating, minutes = 0, skipped = false }: Props = $props();

	let timerBusy = $state(false);
	const timing = $derived(page.data.timer?.habit_id === habit.id);
	const timerForm = timerSubmit({ before: () => (timerBusy = true), after: () => (timerBusy = false) });

	// Shown straight away while it saves.
	let pending = $state<number | null | undefined>(undefined);
	const shown = $derived(pending === undefined ? rating : pending);
	const clear = () => (pending = undefined);

	const tickWith = (r: number) => instant(() => (pending = r), clear);
	const untick = instant(() => (pending = null), clear);
	let saving = $state(false);
	const skip = instant(() => (saving = true), () => (saving = false));
</script>

<li class:done={shown !== null}>
	<span class="name">{shown !== null ? '✓ ' : ''}{habit.name}{#if skipped && shown === null}<span class="skipped"> – skipped</span>{/if}</span>
	{#if minutes || habit.allowance_minutes}
		<span class="time">{minutes ? `${minutes} min today` : ''}{minutes && habit.allowance_minutes ? ' of ' : ''}{habit.allowance_minutes ? `${habit.allowance_minutes} min allowed` : ''}</span>
	{/if}
	<div class="buttons">
		{#if shown === null}
			<form method="POST" action="?/habitTick" use:enhance={tickWith(DONE_RATING)}>
				<input type="hidden" name="id" value={habit.id} />
				<input type="hidden" name="rating" value={DONE_RATING} />
				<button>Done</button>
			</form>
			<form method="POST" action={skipped ? '?/habitUnskip' : '?/habitSkip'} use:enhance={skip}>
				<input type="hidden" name={skipped ? 'which' : 'id'} value={habit.id} />
				<button disabled={saving} aria-label="{skipped ? 'Unskip' : 'Skip today'}: {habit.name}">{skipped ? 'Unskip' : 'Skip'}</button>
			</form>
		{/if}
		<form method="POST" action={timing ? '/timer?/stop' : '/timer?/start'} use:enhance={timerForm}>
			<input type="hidden" name="habit" value={habit.id} />
			<button class="timer" class:on={timing} disabled={timerBusy} aria-label="{timing ? 'Stop timing' : 'Time'}: {habit.name}">{timing ? '■ Stop' : '⏱'}</button>
		</form>
		{#if shown !== null}
			<form method="POST" action="?/habitUntick" use:enhance={untick}>
				<input type="hidden" name="id" value={habit.id} />
				<button class="untick">Untick</button>
			</form>
		{/if}
	</div>
</li>

<style>
	li { list-style: none; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.name { font-weight: 500; }
	.skipped { color: var(--skip); font-weight: 400; }
	li.done .name { color: var(--accent-text); }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.35rem; }
	button {
		font: inherit; font-family: var(--font-mono); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; padding: 0.3rem 0.5rem; border-radius: var(--radius);
		border: 1px solid var(--line); background: none; color: inherit; cursor: pointer;
	}
	.time { display: block; font-size: 0.8rem; color: var(--muted); }
	button.timer.on { background: var(--danger); border-color: var(--danger); color: var(--on-accent); }
	button.untick { border: none; text-decoration: underline; color: var(--muted); }
</style>
