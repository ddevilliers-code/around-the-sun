<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { RANKS, rankLabel } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';
	import { TASK_REPEATS, WEEKDAYS, repeatLabel } from '#lib/recurrence.ts';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';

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
		/** Where it's shown: changes which buttons appear. */
		place: 'to-sort' | 'dump' | 'today';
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
			if (place !== 'to-sort' && !edited.category_id) gone = true;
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
		<div class="line">
			<form method="POST" action="?/tick" class="tick" use:enhance={markDone}>
				<input type="hidden" name="id" value={task.id} />
				<button aria-label="Tick done: {title}" disabled={isDone}>{isDone ? '✓' : ''}</button>
			</form>
			<div class="text">
				<span class="title">{isFrog ? '🐸 ' : ''}{title}</span>
				{#if place === 'to-sort' && (task.source || sug?.question || sug?.flags?.length)}
					<span class="meta">
						{task.source === 'voice' ? 'from your voice dump' : task.source === 'paste' ? 'from pasted text' : ''}{#each sug?.flags ?? [] as f (f)}<span class="flag"> · {f}</span>{/each}
					</span>
					{#if sug?.question}<span class="q">? {sug.question}</span>{/if}
				{/if}
				{#if place !== 'to-sort'}
					<span class="meta">
						{categoryName} · {rankLabel(task.rank)}{task.due_date ? ` · due ${shortDate(task.due_date)}` : ''}{repeats ? ` · ↻ ${repeats}` : ''} · {task.estimate?.label ?? (task.estimate_minutes ? `${task.estimate_minutes} min · you set` : '30 min · estimate')}{task.worked ? ` · worked ${task.worked} min` : ''}
					</span>
				{/if}
			</div>
		</div>

		{#if place === 'to-sort' && !isDone}
			<form method="POST" action="?/update" class="sort" use:enhance={hide}>
				<input type="hidden" name="id" value={task.id} />
				<select name="category_id" required aria-label="Category">
					<option value="" disabled selected={!(task.category_id ?? sug?.category_id)}>Category…</option>
					{#each categories as c (c.id)}
						<option value={c.id} selected={c.id === (task.category_id ?? sug?.category_id)}>{c.name}</option>
					{/each}
				</select>
				<select name="rank" required aria-label="Rank">
					<option value="" disabled selected={!(task.rank ?? sug?.rank)}>Rank…</option>
					{#each RANKS as r (r.value)}
						<option value={r.value} selected={r.value === (task.rank ?? sug?.rank)}>{r.label}</option>
					{/each}
				</select>
				<input type="date" name="due_date" value={task.due_date ?? sug?.due_date ?? ''} aria-label="Due date (optional)" />
				<button>Sort it</button>
			</form>
		{/if}

		{#if !isDone}
			<div class="buttons">
				{#if place === 'dump'}
					<form method="POST" action="?/today" use:enhance={hide}>
						<input type="hidden" name="id" value={task.id} /><button class="plain">Do today</button>
					</form>
				{/if}
				{#if place === 'today'}
					<form method="POST" action={timing ? '/timer?/stop' : '/timer?/start'} use:enhance={timerForm}>
						<input type="hidden" name="task" value={task.id} />
						<button class="plain timer" class:on={timing} disabled={timerBusy}>{timing ? '■ Stop' : '⏱ Start'}</button>
					</form>
					{#if !isFrog}
						<form method="POST" action="?/frog" use:enhance={crown}>
							<input type="hidden" name="id" value={task.id} /><button class="plain">Make frog 🐸</button>
						</form>
					{/if}
					<form method="POST" action="?/offToday" use:enhance={hide}>
						<input type="hidden" name="id" value={task.id} /><button class="plain">Not today</button>
					</form>
				{/if}
				<form method="POST" action="?/remove" use:enhance={hide}>
					<input type="hidden" name="id" value={task.id} />
					<button class="plain danger" aria-label="Delete: {title}">Delete</button>
				</form>
				<details bind:open={editOpen}>
					<summary>Edit</summary>
					<form method="POST" action="?/update" class="edit" use:enhance={saveEdit}>
						<input type="hidden" name="id" value={task.id} />
						<label>Title <input name="title" value={title} maxlength="200" required /></label>
						<label>
							Category
							<select name="category_id">
								<option value="" selected={!categoryId}>None (back to To sort)</option>
								{#each categories as c (c.id)}
									<option value={c.id} selected={c.id === categoryId}>{c.name}</option>
								{/each}
							</select>
						</label>
						{#if place !== 'to-sort'}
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
								<fieldset class="days">
									{#each WEEKDAYS as d (d.value)}
										<label class="day">
											<input type="checkbox" name="repeat_days" value={d.value} checked={task.repeat_days?.includes(d.value) ?? false} />
											{d.short}
										</label>
									{/each}
								</fieldset>
							{/if}
							{#if repeatKind}
								<p class="hint">Counts from the due date (or today if there isn’t one). Ticking it done makes the next one.</p>
							{/if}
						{/if}
						<div class="buttons">
							<button>Save</button>
							<button formaction="?/remove" class="plain danger">Delete</button>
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
				</details>
			</div>
		{/if}
	</li>
{/if}

<style>
	li { border-bottom: 1px solid #eee7dc; padding: 0.6rem 0; list-style: none; }
	li.frog { background: #f1f6ec; border-radius: 0.5rem; padding: 0.6rem; }
	.line { display: flex; gap: 0.75rem; align-items: flex-start; }
	.tick button {
		width: 1.6rem; height: 1.6rem; border-radius: 50%; border: 2px solid #1f2a44;
		background: none; cursor: pointer; padding: 0; color: #2f6b3a; font-weight: 700;
	}
	.text { display: grid; }
	.title { font-weight: 500; }
	li.done .title { text-decoration: line-through; color: #4a5468; }
	.meta { font-size: 0.85rem; color: #4a5468; }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.4rem; padding-left: 2.35rem; }
	.edit .buttons { padding-left: 0; }
	.sort, .edit { display: grid; gap: 0.5rem; margin-top: 0.5rem; padding-left: 2.35rem; }
	.edit { padding-left: 0; }
	label { display: grid; gap: 0.2rem; font-size: 0.9rem; }
	summary { cursor: pointer; color: #4a5468; font-size: 0.9rem; }
	button, input, select { font: inherit; padding: 0.4rem 0.7rem; border-radius: 0.5rem; border: 1px solid #c9c2b6; }
	button { background: #1f2a44; color: #fbf8f3; border: none; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid #c9c2b6; font-size: 0.9rem; }
	button.danger { color: #9b2c2c; border-color: #e0b4b4; }
	.days { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.day { display: flex; gap: 0.25rem; align-items: center; }
	.hint { font-size: 0.8rem; color: #4a5468; margin: 0; }
	.flag { color: #8a6a12; }
	.q { font-size: 0.85rem; font-style: italic; color: #1f2a44; }
	button.timer.on { background: #9b2c2c; color: #fbf8f3; border-color: #9b2c2c; }
	.runs { display: grid; gap: 0.25rem; margin-top: 0.5rem; }
	.run { display: flex; gap: 0.5rem; align-items: center; font-size: 0.85rem; }
	.run .check { color: #9b2c2c; }
	button.x { padding: 0 0.4rem; }
</style>
