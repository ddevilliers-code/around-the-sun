<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { rankLabel } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';
	import { customOf, repeatLabel } from '#lib/recurrence.ts';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import Icon from './Icon.svelte';
	import TaskEdit from './TaskEdit.svelte';
	import RankFlag from './RankFlag.svelte';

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
			repeat_every?: number | null;
			repeat_unit?: string | null;
			repeat_after_done?: boolean | null;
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
			energy?: string | null;
			waiting_on?: string;
			show_early_days?: number;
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
	const repeats = $derived(repeatLabel(task.repeat_kind ?? null, task.repeat_days ?? [], customOf(task)));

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
	// The frog's small celebration lasts a moment past the save.
	let celebrating = $state(false);
	const markDone = instant(() => {
		doneNow = true;
		if (isFrog) {
			celebrating = true;
			setTimeout(() => (celebrating = false), 1500);
		}
	}, reset);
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
	<!-- Batch L-1: a small glow when the frog is done (none if the phone asks for less motion). -->
	<li class:done={isDone} class:frog={isFrog} class:celebrate={celebrating}>
		<!-- The key information on one line; small icons beside it; editing opens underneath. -->
		<div class="line">
			<form method="POST" action="?/tick" class="tick" use:enhance={markDone}>
				<input type="hidden" name="id" value={task.id} />
				<button class="hit" aria-label="Tick done: {title}" disabled={isDone}>{isDone ? '✓' : ''}</button>
			</form>
			<div class="text">
				<span class="title">{isFrog ? '🐸 ' : ''}{title}</span>
				<span class="meta" title="{categoryName} · {rankLabel(task.rank)}{repeats ? ` · repeats ${repeats}` : ''}">{task.estimate?.label ?? (task.estimate_minutes ? `${task.estimate_minutes} min · you set` : '30 min · estimate')}{task.due_date ? ` · due ${shortDate(task.due_date)}` : ''}{repeats ? ' · ↻' : ''}{task.worked ? ` · worked ${task.worked} min` : ''}{task.energy ? ` · ${task.energy} energy` : ''}</span>
			</div>
			{#if !isDone}
				<div class="icons">
					<RankFlag id={task.id} rank={task.rank} {title} />
					{#if place === 'dump'}
						<form method="POST" action="?/today" use:enhance={hide}>
							<input type="hidden" name="id" value={task.id} />
							<button title="Do today" aria-label="Do today: {title}"><Icon name="sun" /></button>
						</form>
					{/if}
					{#if place === 'today'}
						<!-- Batch L-1: focus mode (just this task and its timer). -->
						<a class="focus" href="/focus/{task.id}" title="Focus on this" aria-label="Focus on: {title}">◎</a>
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

		{#if editOpen && !isDone}
			<TaskEdit {task} {categories} {goals} submit={saveEdit} onclose={() => (editOpen = false)} />
		{/if}
	</li>
{/if}

<style>
	li { border-bottom: 1px solid var(--line); padding: 0.4rem 0; list-style: none; }
	li.frog { background: transparent; border-bottom: none; }
	.line { display: flex; flex-wrap: wrap; gap: 0.1rem 0.5rem; align-items: center; }
	.tick button {
		width: 1.4rem; height: 1.4rem; border-radius: 0; border: 2px solid var(--muted);
		background: none; cursor: pointer; padding: 0; color: var(--accent-text); font-weight: 700; flex: none;
	}
	.text { flex: 1 1 8rem; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.5rem; }
	.title { font-weight: 500; overflow-wrap: anywhere; }
	li.done .title { text-decoration: line-through; color: var(--muted); }
	.meta { font-size: 0.75rem; color: var(--muted); }
	.icons { display: flex; align-items: center; gap: 0; flex: none; margin-left: auto; }
	.icons button {
		display: grid; place-items: center; width: 1.75rem; height: 1.9rem; padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.icons button.on { color: var(--on-accent); background: var(--danger); }
	.icons button.bin { color: var(--danger); }
	@media (min-width: 900px) { .icons button { width: 2.3rem; height: 2.4rem; } }
	@media (max-width: 600px) { .icons button { width: 2rem; height: 2rem; } }
	.icons button.emoji { font-size: 1rem; }
	.icons .focus { display: grid; place-items: center; width: 1.75rem; height: 1.9rem; color: var(--muted); text-decoration: none; font-size: 1.05rem; border-radius: var(--radius); }
	@media (min-width: 900px) { .icons .focus { width: 2.3rem; height: 2.4rem; } }
	@media (max-width: 600px) { .icons .focus { width: 2rem; height: 2rem; } }
	li.celebrate { animation: frog-done 1.4s ease-out; }
	@keyframes frog-done {
		0% { box-shadow: 0 0 0 0 var(--accent); }
		40% { box-shadow: 0 0 18px 4px var(--accent); }
		100% { box-shadow: 0 0 0 0 transparent; }
	}
	@media (prefers-reduced-motion: reduce) { li.celebrate { animation: none; } }
	.icons button[aria-expanded='true'] { background: var(--line); color: var(--text); }
</style>
