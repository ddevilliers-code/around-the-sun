<script lang="ts">
	// Today's habits as a compact grid (batch B): one row per routine, one tap box per
	// habit, as little text as possible. The pen shows the details (timer, minutes,
	// allowance) underneath, using the existing habit rows.
	// Batch T-1: "Skip" beside a routine (or the whole day) marks what's left as skipped: not
	// done, not a failure. One tap, and the note that follows has Undo.
	// Batch Z-2: when each habit comes with its last seven days (Today), the habits are a list:
	// the mark, the name, and seven small blocks (filled = done, a dash = skipped, an empty
	// outline = missed, faint = not due). A screen reader hears the counts instead.
	import HabitTap from './HabitTap.svelte';
	import HabitRow from './HabitRow.svelte';
	import Icon from './Icon.svelte';
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { habitCount, weekWords } from '#lib/today.ts';

	interface Props {
		routines: {
			value: string;
			label: string;
			habits: { habit: { id: string; name: string; allowance_minutes?: number | null }; rating: number | null; skipped?: boolean; week?: { day: string; state: string }[] }[];
		}[];
		/** Minutes timed today, by habit id (for the details). */
		minutes?: Record<string, number>;
	}
	let { routines, minutes = {} }: Props = $props();

	let details = $state(false);
	const count = $derived(habitCount(routines));
	const list = $derived(routines.some((r) => r.habits.some((h) => h.week)));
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

<div class="bar" class:list>
	<span class="count">{count.done}/{count.total} done{count.skipped ? ` · ${count.skipped} skipped` : ''}</span>
	{@render skipButton('all', routines, 'the rest of today')}
	<button type="button" class="pen" onclick={() => (details = !details)} aria-expanded={details} title="Details (timer, minutes, levels)" aria-label="Habit details"><Icon name="pen" size={16} /></button>
</div>

{#each routines as r (r.value)}
	<div class="routine" class:list>
		<div class="label"><span>{r.label}</span>{@render skipButton(r.value, [r], `the rest of ${r.label.toLowerCase()}`)}</div>
		{#if list}
			<ul class="rows">
				{#each r.habits as h (h.habit.id)}
					<li>
						<HabitTap habit={h.habit} rating={h.rating} skipped={h.skipped} row />
						{#if h.week}
							<span class="wk" role="img" aria-label="Last 7 days: {weekWords(h.week)}" title="Last 7 days: {weekWords(h.week)}">{#each h.week as c (c.day)}<i class={c.state}></i>{/each}</span>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<div class="taps">
				{#each r.habits as h (h.habit.id)}<HabitTap habit={h.habit} rating={h.rating} skipped={h.skipped} />{/each}
			</div>
		{/if}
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
	/* Batch Z-2: the list (Today). The card's heading already says "2 of 5". */
	.bar.list .count { display: none; }
	.routine.list { display: block; padding: 0.1rem 0 0.25rem; }
	.routine.list .label { display: flex; align-items: center; justify-content: space-between; width: auto; padding: 0.3rem 0 0.1rem; font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
	.rows { list-style: none; margin: 0; padding: 0; }
	.rows li { display: flex; align-items: center; gap: 0.6rem; padding: 0.12rem 0; min-width: 0; }
	.wk { display: inline-grid; grid-auto-flow: column; gap: 2px; flex: none; }
	.wk i { box-sizing: border-box; width: 0.62rem; height: 0.62rem; border: 1px solid var(--line); }
	.wk i.done { background: var(--accent); border-color: var(--accent); }
	.wk i.skipped { border-color: var(--skip); background: linear-gradient(var(--skip), var(--skip)) center / 60% 2px no-repeat, color-mix(in srgb, var(--skip) 25%, transparent); }
	.wk i.missed { border-color: var(--muted); }
	.wk i.today { border-color: var(--accent); }
	.wk i.not-due, .wk i.before { opacity: 0.3; }
	.details { margin-top: 0.5rem; }
	.details h3 { font-size: var(--t-body); margin: 0.75rem 0 0.2rem; color: var(--muted); }
	.details ul { padding: 0; margin: 0; }
</style>
