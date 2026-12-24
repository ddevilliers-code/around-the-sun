<script lang="ts">
	// Today's habits as a compact grid (batch B): one row per routine, one tap box per
	// habit, as little text as possible. The pen shows the details (timer, minutes,
	// allowance) underneath, using the existing habit rows.
	// Batch T-1: "Skip" beside a routine (or the whole day) marks what's left as skipped: not
	// done, not a failure. One tap, and the note that follows has Undo.
	import HabitTap from './HabitTap.svelte';
	import HabitRow from './HabitRow.svelte';
	import Icon from './Icon.svelte';
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';

	interface Props {
		routines: { value: string; label: string; habits: { habit: { id: string; name: string; allowance_minutes?: number | null }; rating: number | null; skipped?: boolean }[] }[];
		/** Minutes timed today, by habit id (for the details). */
		minutes?: Record<string, number>;
	}
	let { routines, minutes = {} }: Props = $props();

	let details = $state(false);
	const done = $derived(routines.reduce((a, r) => a + r.habits.filter((h) => h.rating !== null).length, 0));
	const total = $derived(routines.reduce((a, r) => a + r.habits.length, 0));
	type Row = Props['routines'][number];
	const skippedIn = (list: Row[]) => list.reduce((a, r) => a + r.habits.filter((h) => h.rating === null && h.skipped).length, 0);
	const leftIn = (list: Row[]) => list.reduce((a, r) => a + r.habits.filter((h) => h.rating === null && !h.skipped).length, 0);
	let busy = $state(false);
	const saving = instant(() => (busy = true), () => (busy = false));
</script>

{#snippet skipButton(which: string, list: Row[], name: string)}
	{#if leftIn(list) || skippedIn(list)}
		{@const back = !leftIn(list)}
		<form method="POST" action={back ? '?/habitUnskip' : '?/routineSkip'} use:enhance={saving}>
			<input type="hidden" name="which" value={which} />
			<button class="skip hit" disabled={busy} aria-label={back ? `Unskip ${name}` : `Skip ${name}`}>{back ? 'Unskip' : which === 'all' ? 'Skip day' : 'Skip'}</button>
		</form>
	{/if}
{/snippet}

<div class="bar">
	<span class="count">{done}/{total - skippedIn(routines)} done{skippedIn(routines) ? ` · ${skippedIn(routines)} skipped` : ''}</span>
	{@render skipButton('all', routines, 'the rest of today')}
	<button type="button" class="pen" onclick={() => (details = !details)} aria-expanded={details} title="Details (timer, minutes, levels)" aria-label="Habit details"><Icon name="pen" size={16} /></button>
</div>

{#each routines as r (r.value)}
	<div class="routine">
		<div class="label"><span>{r.label}</span>{@render skipButton(r.value, [r], `the rest of ${r.label.toLowerCase()}`)}</div>
		<div class="taps">
			{#each r.habits as h (h.habit.id)}<HabitTap habit={h.habit} rating={h.rating} skipped={h.skipped} />{/each}
		</div>
	</div>
{/each}

{#if details}
	<div class="details">
		{#each routines as r (r.value)}
			<h3>{r.label}</h3>
			<ul>
				{#each r.habits as h (h.habit.id)}
					<HabitRow habit={h.habit} rating={h.rating} skipped={h.skipped} minutes={minutes[h.habit.id] ?? 0} />
				{/each}
			</ul>
		{/each}
	</div>
{/if}

<style>
	.bar { display: flex; justify-content: flex-end; align-items: center; gap: 0.4rem; margin: -0.2rem 0 0.2rem; }
	.count { font-family: var(--font-mono); font-size: var(--t-small); letter-spacing: 0.08em; color: var(--muted); }
	.pen { display: grid; place-items: center; width: 1.8rem; height: var(--ctl-sm); min-height: 0; padding: 0; border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer; }
	.pen[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.routine { display: flex; gap: 0.5rem; align-items: flex-start; padding: 0.35rem 0; border-bottom: 1px solid var(--line); }
	.label { width: 3.8rem; flex: none; font-size: var(--t-small); color: var(--muted); padding-top: 0.45rem; }
	.skip { font: inherit; font-size: var(--t-small); padding: 0.1rem 0; border: none; background: none; color: var(--muted); text-decoration: underline; cursor: pointer; }
	.skip:disabled { opacity: 0.5; }
	.taps { display: flex; flex-wrap: wrap; gap: 0.35rem 0.15rem; }
	.details { margin-top: 0.5rem; }
	.details h3 { font-size: var(--t-body); margin: 0.75rem 0 0.2rem; color: var(--muted); }
	.details ul { padding: 0; margin: 0; }
</style>
