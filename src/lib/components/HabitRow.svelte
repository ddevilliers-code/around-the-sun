<script lang="ts">
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { RATINGS } from '#lib/habit-library.ts';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';

	interface Props {
		habit: { id: string; name: string; allowance_minutes?: number | null };
		/** Minutes timed on this habit today. */
		minutes?: number;
		/** Today's rating, or null when not ticked yet. */
		rating: number | null;
	}
	let { habit, rating, minutes = 0 }: Props = $props();

	let timerBusy = $state(false);
	const timing = $derived(page.data.timer?.habit_id === habit.id);
	const timerForm = timerSubmit({ before: () => (timerBusy = true), after: () => (timerBusy = false) });

	// Shown straight away while it saves.
	let pending = $state<number | null | undefined>(undefined);
	const shown = $derived(pending === undefined ? rating : pending);
	const clear = () => (pending = undefined);

	const tickWith = (r: number) => instant(() => (pending = r), clear);
	const untick = instant(() => (pending = null), clear);
</script>

<li class:done={shown !== null}>
	<span class="name">{shown !== null ? '✓ ' : ''}{habit.name}</span>
	{#if minutes || habit.allowance_minutes}
		<span class="time">{minutes ? `${minutes} min today` : ''}{minutes && habit.allowance_minutes ? ' of ' : ''}{habit.allowance_minutes ? `${habit.allowance_minutes} min allowed` : ''}</span>
	{/if}
	<div class="buttons">
		{#each RATINGS as r (r.value)}
			<form method="POST" action="?/habitTick" use:enhance={tickWith(r.value)}>
				<input type="hidden" name="id" value={habit.id} />
				<input type="hidden" name="rating" value={r.value} />
				<button class:chosen={shown === r.value} aria-pressed={shown === r.value}>{r.label}</button>
			</form>
		{/each}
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
	li.done .name { color: var(--accent-text); }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.35rem; }
	button {
		font: inherit; font-family: var(--font-mono); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.04em; padding: 0.3rem 0.5rem; border-radius: var(--radius);
		border: 1px solid var(--line); background: none; color: inherit; cursor: pointer;
	}
	button.chosen { background: var(--accent); border-color: var(--accent-text); color: var(--on-accent); }
	.time { display: block; font-size: 0.8rem; color: var(--muted); }
	button.timer.on { background: var(--danger); border-color: var(--danger); color: var(--on-accent); }
	button.untick { border: none; text-decoration: underline; color: var(--muted); }
</style>
