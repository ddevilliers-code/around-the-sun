<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { RANKS, rankLabel } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';
	import { TASK_REPEATS, WEEKDAYS, repeatLabel } from '#lib/recurrence.ts';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import Icon from './Icon.svelte';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			is_frog: boolean;
			done_at: string | null;
			repeat_kind?: string | null;
			repeat_days?: number[] | null;
			estimate_minutes?: number | null;
			goal_id?: string | null;
			quantity?: number | null;
			/** Estimate with where it comes from (you set / learned / default). */
			estimate?: { label: string };
			/** Minutes timed on this task so far. */
			worked?: number;
			runs?: { id: string; minutes: number; check: boolean }[];
			/** AI suggestions for dumped items: pre-picked in To sort, never applied without you. */
			ai_suggestion?: { category_id: string | null; rank: string | null; due_date: string | null; question: string | null; flags: string[] } | null;
			source?: 'voice' | 'paste' | null;
		};
		categories: { id: string; name: string }[];
		/** Where it's shown: changes which icons appear. (To sort uses SortRow.) */
		place: 'dump' | 'today';
		/** Goals this task can be linked to. */
		goals?: { id: string; title: string }[];
	}

	let { task, categories, place, goals = [] }: Props = $props();

	// Instant changes shown while the save happens in the background.
	let gone = $state(false); // moved off this list or deleted
	let doneNow = $state(false);
	let frogNow = $state(false);
	let edited = $state<{ title: string; category_id: string | null } | null>(null);
	let editOpen = $state(false);
	// Starts from the saved value; after that it follows the dropdown.
	// svelte-ignore state_referenced_locally
	let repeatKind = $state(task.repeat_kind ?? '');
	const repeats = $derived(repeatLabel(task.repeat_kind ?? null, task.repeat_days ?? []));

	const reset = () => {
		gone = false;
		doneNow = false;
		frogNow = false;
		edited = null;
	};

	const sug = $derived(task.ai_suggestion ?? null);
	const isDone = $derived(doneNow || !!task.done_at);
	const isFrog = $derived(frogNow || task.is_frog);
	const title = $derived(edited?.title ?? task.title);
	const categoryId = $derived(edited ? edited.category_id : task.category_id);
	const categoryName = $derived(categories.find((c) => c.id === categoryId)?.name ?? 'No category');

	// Timer: is it running on this task right now?
	let timerBusy = $state(false);
	const timing = $derived(page.data.timer?.task_id === task.id);
	const timerForm = timerSubmit({ before: () => (timerBusy = true), after: () => (timerBusy = false) });

	const hide = instant(() => (gone = true), reset);
	const markDone = instant(() => (doneNow = true), reset);
	const crown = instant(() => (frogNow = true), reset);

	// Saving an edit: show the new title/category straight away and close the box.
	// Delete (from the same box) hides the row straight away.
	const saveEdit: SubmitFunction = ({ formData, action }) => {
		if (action.search === '?/remove') {
			gone = true;
		} else {
			edited = {
				title: String(formData.get('title') ?? task.title),
				category_id: String(formData.get('category_id') ?? '') || null
			};
			// Taking away the category sends it back to To sort.
			if (!edited.category_id) gone = true;
		}
		editOpen = false;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				reset();
			}
		};
	};
</script>

{#if !gone}
	<li class:done={isDone} class:frog={isFrog}>
		<!-- The key information on one line; small icons beside it; editing opens underneath. -->
		<div class="line">
			<form method="POST" action="?/tick" class="tick" use:enhance={markDone}>
				<input type="hidden" name="id" value={task.id} />
				<button aria-label="Tick done: {title}" disabled={isDone}>{isDone ? '✓' : ''}</button>
			</form>
			<div class="text">
				<span class="title">{isFrog ? '🐸 ' : ''}{title}</span>
			</div>
			{#if !isDone}
				<div class="icons">
					{#if place === 'dump'}
						<form method="POST" action="?/today" use:enhance={hide}>
							<input type="hidden" name="id" value={task.id} />
							<button title="Do today" aria-label="Do today: {title}"><Icon name="sun" /></button>
						</form>
					{/if}
					{#if place === 'today'}
						<form method="POST" action={timing ? '/timer?/stop' : '/timer?/start'} use:enhance={timerForm}>
							<input type="hidden" name="task" value={task.id} />
							<button class:on={timing} disabled={timerBusy} title={timing ? 'Stop timer' : 'Start timer'} aria-label="{timing ? 'Stop timer' : 'Start timer'}: {title}"><Icon name={timing ? 'stop' : 'timer'} /></button>
						</form>
						{#if !isFrog}
							<form method="POST" action="?/frog" use:enhance={crown}>
								<input type="hidden" name="id" value={task.id} />
								<button class="emoji" title="Make it the frog" aria-label="Make frog: {title}">🐸</button>
							</form>
						{/if}
						<form method="POST" action="?/offToday" use:enhance={hide}>
							<input type="hidden" name="id" value={task.id} />
							<button title="Not today (back to the Dump)" aria-label="Not today: {title}"><Icon name="back" /></button>
						</form>
					{/if}
					<button type="button" onclick={() => (editOpen = !editOpen)} title="Edit" aria-label="Edit: {title}" aria-expanded={editOpen}><Icon name="pen" /></button>
					<form method="POST" action="?/remove" use:enhance={hide}>
						<input type="hidden" name="id" value={task.id} />
						<button class="bin" title="Delete" aria-label="Delete: {title}"><Icon name="bin" /></button>
					</form>
				</div>
			{/if}
		</div>

		<div class="meta">
					{categoryName} · {rankLabel(task.rank)}{task.due_date ? ` · due ${shortDate(task.due_date)}` : ''}{repeats ? ` · ↻ ${repeats}` : ''} · {task.estimate?.label ?? (task.estimate_minutes ? `${task.estimate_minutes} min · you set` : '30 min · estimate')}{task.worked ? ` · worked ${task.worked} min` : ''}
		</div>
		{#if editOpen && !isDone}
			<form method="POST" action="?/update" class="edit" use:enhance={saveEdit}>
				<input type="hidden" name="id" value={task.id} />
				<label class="wide">Title <input name="title" value={title} maxlength="200" required /></label>
				<label>
					Category
					<select name="category_id">
						<option value="" selected={!categoryId}>None (back to To sort)</option>
						{#each categories as c (c.id)}
							<option value={c.id} selected={c.id === categoryId}>{c.name}</option>
						{/each}
					</select>
				</label>
				<label>
					Rank
					<select name="rank">
						{#each RANKS as r (r.value)}
							<option value={r.value} selected={r.value === task.rank}>{r.label}</option>
						{/each}
					</select>
				</label>
				<label>Due date <input type="date" name="due_date" value={task.due_date ?? ''} /></label>
				<label>
					Goal
					<select name="goal_id">
						<option value="" selected={!task.goal_id}>None</option>
						{#each goals as g (g.id)}
							<option value={g.id} selected={g.id === task.goal_id}>{g.title}</option>
						{/each}
					</select>
				</label>
				<label>
					Time needed (min)
					<input type="number" name="estimate_minutes" min="1" max="1440" value={task.estimate_minutes ?? ''} placeholder="30 (estimate)" />
				</label>
				<label>
					How many (e.g. 10 emails)
					<input type="number" name="quantity" min="1" max="10000" value={task.quantity ?? ''} placeholder="1" />
				</label>
				<label>
					Repeats
					<select name="repeat_kind" bind:value={repeatKind}>
						<option value="">Doesn’t repeat</option>
						{#each TASK_REPEATS as r (r.value)}
							<option value={r.value}>{r.label}</option>
						{/each}
					</select>
				</label>
				{#if repeatKind === 'days'}
					<fieldset class="days wide">
						{#each WEEKDAYS as d (d.value)}
							<label class="day">
								<input type="checkbox" name="repeat_days" value={d.value} checked={task.repeat_days?.includes(d.value) ?? false} />
								{d.short}
							</label>
						{/each}
					</fieldset>
				{/if}
				{#if repeatKind}
					<p class="hint wide">Counts from the due date (or today if there isn’t one). Ticking it done makes the next one.</p>
				{/if}
				<div class="buttons wide">
					<button>Save</button>
					<button type="button" class="plain" onclick={() => (editOpen = false)}>Close</button>
				</div>
			</form>
			{#if task.runs?.length}
				<div class="runs">
					<span class="hint">Timed runs (remove any started by accident):</span>
					{#each task.runs as r (r.id)}
						<form method="POST" action="/timer?/removeRun" use:enhance={timerForm} class="run">
							<input type="hidden" name="id" value={r.id} />
							<span class:check={r.check}>{r.check ? `⚠ ${r.minutes} min · check this run` : `${r.minutes} min`}</span>
							<button class="plain x" aria-label="Remove this run">×</button>
						</form>
					{/each}
				</div>
			{/if}
		{/if}
	</li>
{/if}

<style>
	li { border-bottom: 1px solid var(--line); padding: 0.4rem 0; list-style: none; }
	li.frog { background: transparent; border-bottom: none; }
	.line { display: flex; gap: 0.5rem; align-items: center; }
	.tick button {
		width: 1.4rem; height: 1.4rem; border-radius: 0; border: 2px solid var(--muted);
		background: none; cursor: pointer; padding: 0; color: var(--accent-text); font-weight: 700; flex: none;
	}
	.text { flex: 1; min-width: 0; display: grid; }
	.title { font-weight: 500; overflow-wrap: anywhere; }
	li.done .title { text-decoration: line-through; color: var(--muted); }
	.meta { font-size: 0.75rem; color: var(--muted); margin: 0.1rem 0 0 1.9rem; }
	.icons { display: flex; align-items: center; gap: 0; flex: none; }
	.icons button {
		display: grid; place-items: center; width: 1.75rem; height: 1.9rem; padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.icons button.on { color: var(--on-accent); background: var(--danger); }
	.icons button.bin { color: var(--danger); }
	.icons button.emoji { font-size: 1rem; }
	.icons button[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.edit { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.5rem; margin: 0.5rem 0 0.25rem 1.9rem; }
	.wide { grid-column: 1 / -1; }
	label { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--muted); }
	input, select { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); min-width: 0; color: var(--text); }
	.buttons { display: flex; gap: 0.5rem; }
	.buttons button { font: inherit; font-size: 0.9rem; padding: 0.4rem 0.8rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.buttons button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	.days { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.day { display: flex; gap: 0.25rem; align-items: center; font-size: 0.85rem; }
	.hint { font-size: 0.8rem; color: var(--muted); margin: 0; }
	.runs { display: grid; gap: 0.25rem; margin: 0.25rem 0 0.25rem 1.9rem; }
	.run { display: flex; gap: 0.5rem; align-items: center; font-size: 0.85rem; }
	.run .check { color: var(--danger); }
	button.x { background: none; border: 1px solid var(--line); border-radius: var(--radius); cursor: pointer; padding: 0 0.4rem; }
</style>
