<script lang="ts">
	// One item in To sort, on one line where it fits (batch A):
	//   ← bump · ☐ tick · title · flag · ⇅ (pulsing: needs a category) · date · pen · bin
	// On a narrow phone column the icons drop under the title, only when there's no room.
	// The flag is tapped to rank (no dropdown). ⇅ opens the category picker. Once an item
	// has a category and a rank it moves to the sorted Dump.
	// Batch Z-2 (24 Dec 2026): a calm row. At rest it shows the rank's edge, the tick, the name and
	// the two things that sort it (the flag and the category), then "more". Date, time needed,
	// Edit and Delete are still here: they show when the mouse is on the row, when you reach them
	// with the keyboard, or on a line of their own after "more".
	import { enhance } from '$app/forms';
	import Mark from './Mark.svelte';
	import type { SubmitFunction } from '$app/forms';
	import { shortDate } from '#lib/days.ts';
	import type { Category } from '#lib/categories.ts';
	import Icon from './Icon.svelte';
	import RankFlag from './RankFlag.svelte';
	import RankEdge from './RankEdge.svelte';
	import CategoryPicker from './CategoryPicker.svelte';
	import SortChips from './SortChips.svelte';
	import TaskEdit from './TaskEdit.svelte';
	import DateRepeat from './DateRepeat.svelte';
	import WheelPicker from './WheelPicker.svelte';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			estimate_minutes?: number | null;
			repeat_kind?: string | null;
			repeat_days?: number[] | null;
			repeat_every?: number | null;
			repeat_unit?: string | null;
			repeat_after_done?: boolean | null;
			goal_id?: string | null;
			quantity?: number | null;
			source?: 'voice' | 'paste' | null;
			ai_suggestion?: { category_id: string | null; rank: string | null; due_date: string | null; question: string | null; flags: string[] } | null;
		};
		categories: Category[];
		/** Your tasks' categories, for the most-used quick buttons. */
		used?: { category_id: string | null }[];
		/** Keeps the page's query when saving (e.g. "day=tomorrow&" on the Plan screen). */
		query?: string;
		/** Plan screen: ← sorts it and puts it on this day. */
		bumpTo?: 'today' | 'tomorrow';
		/** Title of another open item with the same name (possible duplicate; never merged). */
		dupOf?: string | null;
		/** Goals the task can link to (for the full edit box). */
		goals?: { id: string; title: string }[];
		/** It is already on today (added from Today's one line): the row says so. */
		onToday?: boolean;
	}
	let { task, categories, used = [], query = '', bumpTo, dupOf = null, goals = [], onToday = false }: Props = $props();

	const sug = $derived(task.ai_suggestion ?? null);
	let gone = $state(false);
	let doneNow = $state(false);
	// Values changed here, shown straight away while saving.
	let local = $state<{ category_id?: string | null; rank?: string | null; due_date?: string | null; title?: string }>({});
	let open = $state<'' | 'cat' | 'date' | 'time' | 'edit' | 'bump'>('');

	const cat = $derived(local.category_id !== undefined ? local.category_id : task.category_id);
	const rank = $derived(local.rank !== undefined ? local.rank : task.rank);
	const due = $derived(local.due_date !== undefined ? local.due_date : task.due_date);
	const title = $derived(local.title ?? task.title);
	const catName = (id: string | null | undefined) => categories.find((c) => c.id === id)?.name ?? null;
	const act = (name: string) => `?${query}/${name}`;
	const notes = $derived([...(sug?.flags ?? []), ...(sug?.question ? [`AI asks: ${sug.question}`] : [])]);

	let more = $state(false);
	const toggle = (which: typeof open) => (open = open === which ? '' : which);

	/** Saves one field; the row leaves To sort once it has both a category and a rank. */
	const saveField: SubmitFunction = ({ formData }) => {
		for (const k of ['category_id', 'rank', 'due_date', 'title'] as const) {
			if (formData.has(k)) local = { ...local, [k]: String(formData.get(k) ?? '') || null };
		}
		open = '';
		if (cat && rank) gone = true;
		return async ({ update }) => {
			await update({ reset: false });
			local = {};
			gone = false;
		};
	};
	const ranked = (r: string) => {
		local = { ...local, rank: r };
		if (cat) gone = true;
	};
	const hide: SubmitFunction = () => {
		gone = true;
		open = '';
		return async ({ update }) => {
			await update({ reset: false });
			gone = false;
		};
	};
	const mins = $derived(task.estimate_minutes ?? null);
	const timeLabel = $derived(mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60}` : ''}` : `${mins} min`) : '');
	const editSaved: SubmitFunction = () => {
		open = '';
		return async ({ update }) => update({ reset: false });
	};
	const tick: SubmitFunction = () => {
		doneNow = true;
		return async ({ update }) => {
			await update({ reset: false });
			doneNow = false;
		};
	};
</script>

{#if !gone}
	<li data-hit={task.id} class:done={doneNow}>
		<div class="line">
			<RankEdge {rank} />
			{#if bumpTo && !onToday}
				<button type="button" class="bump" onclick={() => toggle('bump')} title="Sort and move to {bumpTo}" aria-label="Sort and move to {bumpTo}: {title}" aria-expanded={open === 'bump'}>←</button>
			{/if}
			<form method="POST" action={act('tick')} use:enhance={tick} class="tick">
				<input type="hidden" name="id" value={task.id} />
				<Mark on={doneNow} label="Tick done: {title}" />
			</form>
			<span class="title" title={notes.join(' · ') || undefined}>{title}{#if notes.length}<span class="note" aria-hidden="true"> ?</span>{/if}
				{#if due}<span class="date" title="Has a date: {shortDate(due)}"><Icon name="calendar" size={12} />{shortDate(due)}</span>{/if}
				{#if onToday}<span class="tag">on today</span>{/if}
				{#if dupOf}<span class="dup" title="Possible duplicate of “{dupOf}”" aria-label="Possible duplicate of {dupOf}">≈</span>{/if}</span>
			<!-- The other tools: out of sight at rest, over the end of the name when they show. -->
			<div class="rest" class:show={more || open === 'edit'}>
				<div class="rest-in">
					<button type="button" class:set={!!due} onclick={() => toggle('date')} title={due ? `Due ${shortDate(due)}` : sug?.due_date ? `Due date (AI guess: ${shortDate(sug.due_date)})` : 'Due date'} aria-label="Due date: {title}" aria-expanded={open === 'date'}><Icon name="calendar" /></button>
					<button type="button" class="time" class:set={!!mins} onclick={() => toggle('time')} title={mins ? `Time needed: ${timeLabel}` : 'Time needed'} aria-label="Time needed: {title}" aria-expanded={open === 'time'}><Icon name="timer" />{#if timeLabel}<small>{timeLabel}</small>{/if}</button>
					<button type="button" onclick={() => toggle('edit')} title="Edit everything" aria-label="Edit: {title}" aria-expanded={open === 'edit'}><Icon name="pen" /></button>
					<form method="POST" action={act('remove')} use:enhance={hide}>
						<input type="hidden" name="id" value={task.id} />
						<button class="bin" title="Delete" aria-label="Delete: {title}"><Icon name="bin" /></button>
					</form>
				</div>
			</div>
			<!-- What sorts it stays on the row: the flag (rank) and the category. -->
			<div class="icons">
				<RankFlag id={task.id} rank={rank} guess={sug?.rank ?? null} {title} {query} onrank={ranked} onsaved={() => ((local = {}), (gone = false))} />
				{#if !cat}
					<button type="button" class="sortme" class:guessed={!!sug?.category_id} onclick={() => toggle('cat')} title={sug?.category_id ? `Needs a category (AI guess: ${catName(sug.category_id)})` : 'Needs a category'} aria-label="Needs a category: {title}" aria-expanded={open === 'cat'}><span class="pulse"><Icon name="sort" /></span></button>
				{:else}
					<button type="button" class="set" onclick={() => toggle('cat')} title="Category: {catName(cat)}" aria-label="Category {catName(cat)}: {title}" aria-expanded={open === 'cat'}><Icon name="tag" /></button>
				{/if}
			</div>
			<button type="button" class="more" onclick={() => (more = !more)} title={more ? 'Fewer actions' : 'More: date, time needed, edit or delete'} aria-label="More for: {title}" aria-expanded={more || open === 'edit'}><Icon name="dots" /></button>
		</div>

		{#if open === 'bump' && bumpTo && !onToday}
			<form method="POST" action={act('sortAndPlan')} use:enhance={hide} class="pop ask">
				<input type="hidden" name="id" value={task.id} />
				<input type="hidden" name="day" value={bumpTo} />
				{#each notes as n (n)}<p class="q">{n}</p>{/each}
				<SortChips key="{task.id}-b" {categories} {used} suggestion={{ category_id: cat ?? sug?.category_id ?? null, rank: rank ?? sug?.rank ?? null }} compact />
				<button>Sort and move to {bumpTo}</button>
			</form>
		{:else if open === 'edit'}
			<TaskEdit {task} {categories} {goals} {query} submit={editSaved} onclose={() => (open = '')} narrow />
		{:else if open}
			<form method="POST" action={act('update')} use:enhance={saveField} class="pop" class:ask={open === 'cat'}>
				<input type="hidden" name="id" value={task.id} />
				{#if open === 'cat'}
					{#each notes as n (n)}<p class="q">{n}</p>{/each}
					<CategoryPicker key="{task.id}-c" {categories} {used} selected={cat} guess={sug?.category_id ?? null} autoSubmit />
				{:else if open === 'date'}
					<DateRepeat due={due ?? sug?.due_date ?? null} repeatKind={task.repeat_kind} repeatDays={task.repeat_days} custom={task} />
					<button>Save</button>
				{:else if open === 'time'}
					<WheelPicker name="estimate_minutes" mode="duration" value={mins} label="Time needed" />
					<button>Save</button>
				{/if}
			</form>
		{/if}
	</li>
{/if}

<style>
	li { position: relative; list-style: none; border-bottom: 1px dashed var(--line); padding: 0.3rem 0.25rem 0.3rem 0.7rem; }
	.line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.1rem 0.35rem; }
	/* Sort it and put it on the day: an outline in the "needs you" colour, not a fill. */
	.bump {
		display: grid; place-items: center; width: 1.7rem; height: 1.9rem; padding: 0; flex: none;
		border: 1px solid var(--hot); border-radius: var(--radius); background: none; color: var(--hot-text); font-weight: 700; font-size: var(--t-head); cursor: pointer;
	}
	.bump[aria-expanded='true'] { background: var(--hot-soft); }
	.tick { flex: none; display: grid; }
	.title { flex: 1 1 4.5rem; min-width: 0; font-weight: 600; font-size: var(--t-body); overflow-wrap: anywhere; }
	@media (pointer: coarse) { .title { font-size: var(--t-head); } }
	.note { color: var(--hot-text); font-weight: 700; }
	.date { display: inline-flex; gap: 0.15rem; align-items: center; margin-left: 0.35rem; font-size: var(--t-small); font-weight: 400; color: var(--accent-text); }
	.tag { margin-left: 0.35rem; font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent-text); white-space: nowrap; }
	.dup { margin-left: 0.3rem; font-weight: 700; color: var(--hot-text); }
	li.done .title { text-decoration: line-through; color: var(--muted); }
	.icons { display: flex; align-items: center; flex: none; }
	.icons button, .rest-in button, .more {
		display: grid; place-items: center; width: 1.45rem; height: var(--ctl-sm); min-height: 0; padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.line :global(svg) { width: 16px; height: 16px; }
	.icons button.set, .rest-in button.set { color: var(--text); }
	.icons button.sortme { color: var(--hot-text); }
	.icons button.sortme .pulse { display: grid; place-items: center; }
	.rest-in button.bin { color: var(--danger); }
	@media (min-width: 900px) { .icons button, .rest-in button, .more { width: 2.3rem !important; height: var(--ctl); min-height: 0; } .bump { width: 2.3rem; height: 2.4rem; } }
	.rest-in button.time { width: auto !important; min-width: 1.32rem; gap: 0.1rem; display: inline-flex; align-items: center; white-space: nowrap; }
	@media (max-width: 600px) { .icons button, .rest-in button, .more { width: 2rem; height: var(--ctl-sm); min-height: 0; } .rest-in button.time { width: auto; min-width: 2rem; } .bump { width: 2rem; height: 2rem; } }
	/* On a touch screen the marks you see at rest are as tall as the row, so a thumb finds them. */
	@media (pointer: coarse) { .icons button, .more { height: var(--ctl); } }
	.rest-in button small { font-size: var(--t-small); font-variant-numeric: tabular-nums; }
	.icons button[aria-expanded='true'], .rest-in button[aria-expanded='true'] { background: var(--line); }
	.more[aria-expanded='true'] { background: var(--pick-bg); color: var(--pick-ink); }
	.rest-in form { display: contents; }

	/* The other tools. At rest they are out of sight, but still there for the keyboard and a
	   screen reader. They lie over the end of the name, so nothing on the row moves. */
	.rest { position: relative; flex: none; align-self: stretch; width: 0; }
	.rest-in { position: absolute; right: 0; top: 0; bottom: 0; display: flex; align-items: center; padding-left: 0.4rem; background: var(--panel-2); box-shadow: -0.6rem 0 0.5rem var(--panel-2); opacity: 0; pointer-events: none; }
	.rest-in:focus-within, li:has(:focus-visible) .rest-in { opacity: 1; pointer-events: auto; }
	li:has(:focus-visible) { background: var(--panel-2); }
	@media (hover: hover) and (pointer: fine) {
		li:hover { background: var(--panel-2); }
		li:hover .rest-in { opacity: 1; pointer-events: auto; }
	}
	/* After "more": a line of their own under the name. */
	.rest.show { order: 5; flex: 1 0 100%; width: auto; }
	.rest.show .rest-in { position: static; flex-wrap: wrap; justify-content: flex-end; padding: 0; background: none; box-shadow: none; opacity: 1; pointer-events: auto; }

	.pop { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.4rem 0 0.2rem; }
	.pop.ask { display: grid; }
	.q { font-style: italic; color: var(--text); font-size: var(--t-small); margin: 0; }
	.pop input:not([type='radio']):not([type='search']) { font: inherit; font-size: var(--t-body); padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); min-width: 0; }
	.pop > button { justify-self: start; min-height: var(--ctl-sm); padding: 0 0.7rem; }
</style>
