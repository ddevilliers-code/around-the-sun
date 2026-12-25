<script lang="ts">
	import { enhance } from '$app/forms';
	import Mark from './Mark.svelte';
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
	import RankEdge from './RankEdge.svelte';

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
		/** The day it is, so a date that is today (or has passed) can say so. */
		today?: string;
	}

	let { task, categories, place, goals = [], today = '' }: Props = $props();

	// Instant changes shown while the save happens in the background.
	let gone = $state(false); // moved off this list or deleted
	let doneNow = $state(false);
	let frogNow = $state(false);
	let edited = $state<{ title: string; category_id: string | null } | null>(null);
	let editOpen = $state(false);
	// Batch Z-2: "more" shows the row's other actions on a line of their own.
	let more = $state(false);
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
	// Added in a hurry (Today's one-line add): it is on the day, and still waits in To sort.
	const unsorted = $derived(!categoryId || !task.rank);
	// The facts under the name: the time it takes (with where that comes from), then the rest.
	const time = $derived(task.estimate?.label ?? (task.estimate_minutes ? `${task.estimate_minutes} min · you set` : '30 min · estimate'));
	const dueSoon = $derived(!!task.due_date && !!today && task.due_date <= today);
	const due = $derived(!task.due_date ? '' : !today || task.due_date > today ? `due ${shortDate(task.due_date)}` : task.due_date === today ? 'due today' : `was due ${shortDate(task.due_date)}`);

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
	<li data-hit={task.id} class:done={isDone} class:frog={isFrog} class:celebrate={celebrating}>
		<!-- Batch Z-2: a calm row. At rest it shows the rank's edge, the tick, the name with its
		     facts under it, one main button and "more". Every other action is still here: they
		     show when the mouse is on the row, when you reach them with the keyboard, or on a line
		     of their own after "more". Editing opens underneath. -->
		<div class="line">
			<RankEdge rank={task.rank} />
			<form method="POST" action="?/tick" class="tick" use:enhance={markDone}>
				<input type="hidden" name="id" value={task.id} />
				<Mark on={isDone} label="Tick done: {title}" disabled={isDone} />
			</form>
			<div class="text">
				<span class="title">{isFrog ? '🐸 ' : ''}{title}</span>
				<span class="meta" title="{categoryName} · {rankLabel(task.rank)}{repeats ? ` · repeats ${repeats}` : ''}">{#if unsorted}<a class="sortme" href="/capture">needs sorting</a>{:else}{categoryName}{/if} · {time}{#if due}{' · '}<span class:soon={dueSoon}>{due}</span>{/if}{repeats ? ' · ↻' : ''}{task.worked ? ` · worked ${task.worked} min` : ''}{task.energy ? ` · ${task.energy} energy` : ''}</span>
			</div>
			{#if !isDone}
				<div class="rest" class:show={more}>
					<div class="rest-in">
						<RankFlag id={task.id} rank={task.rank} {title} />
						{#if place === 'today'}
							<!-- Batch L-1: focus mode (just this task and its timer). -->
							<a class="focus" href="/focus/{task.id}" title="Focus on this" aria-label="Focus on: {title}"><Icon name="focus" /></a>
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
				</div>
				<!-- The one main button: start (or stop) its timer on Today; "do today" in the dump. -->
				{#if place === 'dump'}
					<form method="POST" action="?/today" class="main" use:enhance={hide}>
						<input type="hidden" name="id" value={task.id} />
						<button class="act" title="Do today" aria-label="Do today: {title}"><Icon name="sun" size={16} /></button>
					</form>
				{:else}
					<form method="POST" action={timing ? '/timer?/stop' : '/timer?/start'} class="main" use:enhance={timerForm}>
						<input type="hidden" name="task" value={task.id} />
						<button class="act" class:on={timing} class:lead={isFrog && !timing} disabled={timerBusy} title={timing ? 'Stop timer' : 'Start timer'} aria-label="{timing ? 'Stop timer' : 'Start timer'}: {title}"><Icon name={timing ? 'stop' : 'play'} size={15} />{#if isFrog || timing}<span>{timing ? 'Stop' : 'Start'}</span>{/if}</button>
					</form>
				{/if}
				<button type="button" class="act more" onclick={() => (more = !more)} aria-expanded={more} title={more ? 'Fewer actions' : 'More actions'} aria-label="More actions: {title}"><Icon name="dots" size={16} /></button>
			{/if}
		</div>

		{#if editOpen && !isDone}
			<TaskEdit {task} {categories} {goals} submit={saveEdit} onclose={() => (editOpen = false)} />
		{/if}
	</li>
{/if}

<style>
	li { position: relative; list-style: none; padding: 0.3rem 0.25rem 0.3rem 0.7rem; }
	li:not(:first-child) { border-top: 1px solid var(--line); }
	li.frog { background: transparent; }
	.line { display: flex; flex-wrap: wrap; gap: 0.2rem 0.6rem; align-items: center; }
	.tick { display: contents; }
	.text { flex: 1 1 7rem; min-width: 0; display: grid; }
	.title { font-size: var(--t-body); font-weight: 600; overflow-wrap: anywhere; }
	li.done .title { text-decoration: line-through; color: var(--muted); font-weight: 400; }
	.meta { font-size: var(--t-small); color: var(--muted); }
	.meta .soon, .meta .sortme { color: var(--hot-text); font-weight: 600; }
	@media (pointer: coarse) { .title { font-size: var(--t-head); } }

	/* The one main button and "more". */
	.main { display: contents; }
	.act { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; min-width: var(--ctl-sm); min-height: var(--ctl-sm); padding: 0 0.4rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel-2); color: var(--text); font-size: var(--t-small); font-weight: 700; cursor: pointer; }
	.act.lead { border-color: var(--accent); color: var(--accent-text); padding: 0 0.6rem; }
	.act.on { border-color: var(--danger); background: var(--danger); color: var(--on-accent); padding: 0 0.6rem; }
	.act.more { border-color: transparent; background: none; color: var(--muted); }
	.act.more[aria-expanded='true'] { border-color: var(--pick-line); background: var(--pick-bg); color: var(--pick-ink); }
	@media (pointer: coarse) { .act { min-width: var(--ctl); min-height: var(--ctl); } }
	/* A phone: the frog's button is its mark alone (it still says "Start timer"), so the name has the room. */
	@media (max-width: 599px) {
		.act span { display: none; }
		.act.lead, .act.on { padding: 0 0.4rem; }
	}

	/* The other actions. At rest they are out of sight, but still there for the keyboard and a
	   screen reader. They lie over the end of the name, so nothing on the row moves. */
	.rest { position: relative; flex: none; align-self: stretch; width: 0; }
	.rest-in { position: absolute; right: 0; top: 0; bottom: 0; display: flex; align-items: center; padding-left: 0.4rem; background: var(--panel-2); box-shadow: -0.6rem 0 0.5rem var(--panel-2); opacity: 0; pointer-events: none; }
	.rest-in:focus-within, li:has(:focus-visible) .rest-in { opacity: 1; pointer-events: auto; }
	li:has(:focus-visible) { background: var(--panel-2); }
	@media (hover: hover) and (pointer: fine) {
		li:hover { background: var(--panel-2); }
		li:hover .rest-in { opacity: 1; pointer-events: auto; }
		li:hover .act:not(.more):not(.on) { border-color: var(--accent); color: var(--accent-text); }
	}
	/* After "more": a line of their own under the name, at full size. */
	.rest.show { order: 5; flex: 1 0 100%; width: auto; }
	.rest.show .rest-in { position: static; flex-wrap: wrap; justify-content: flex-end; padding: 0; background: none; box-shadow: none; opacity: 1; pointer-events: auto; }
	.rest-in button {
		display: grid; place-items: center; width: 1.9rem; min-height: var(--ctl-sm); padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.rest-in button:hover, .rest-in .focus:hover { color: var(--text); }
	.rest-in button.bin { color: var(--danger); }
	.rest-in button.emoji { font-size: var(--t-head); }
	.rest-in button[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.rest-in .focus { display: grid; place-items: center; width: 1.9rem; min-height: var(--ctl-sm); color: var(--muted); text-decoration: none; border-radius: var(--radius); }
	@media (pointer: coarse) {
		.rest.show .rest-in button, .rest.show .rest-in .focus { width: var(--ctl); min-height: var(--ctl); }
	}

	li.celebrate { animation: frog-done 1.4s ease-out; }
	@keyframes frog-done {
		0% { box-shadow: 0 0 0 0 var(--accent); }
		40% { box-shadow: 0 0 18px 4px var(--accent); }
		100% { box-shadow: 0 0 0 0 transparent; }
	}
	@media (prefers-reduced-motion: reduce) { li.celebrate { animation: none; } }
</style>
