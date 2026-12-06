<script lang="ts">
	// Quick tools for a sorted Dump item (batch D-1): rank flag, category, date and time
	// needed, each saving straight away; the pen opens the full edit box (handled by the page).
	// The pop-ups sit on their own line under the row (the row is a wrapping flex line).
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { shortDate } from '#lib/days.ts';
	import type { Category } from '#lib/categories.ts';
	import Icon from './Icon.svelte';
	import RankFlag from './RankFlag.svelte';
	import CategoryPicker from './CategoryPicker.svelte';
	import WheelPicker from './WheelPicker.svelte';
	import DateRepeat from './DateRepeat.svelte';

	interface Props {
		task: { id: string; title: string; rank: string | null; category_id: string | null; due_date: string | null; estimate_minutes?: number | null; repeat_kind?: string | null; repeat_days?: number[] | null; repeat_every?: number | null; repeat_unit?: string | null; repeat_after_done?: boolean | null };
		categories: Category[];
		used?: { category_id: string | null }[];
		query?: string;
		/** The pen: open or close the full edit box. */
		editing: boolean;
		onedit: () => void;
		/** The bin: the page's own delete form. */
		remove: SubmitFunction;
	}
	let { task, categories, used = [], query = '', editing, onedit, remove }: Props = $props();

	let open = $state<'' | 'cat' | 'date' | 'time'>('');
	const toggle = (w: typeof open) => (open = open === w ? '' : w);
	const act = (name: string) => `?${query}/${name}`;
	const saved: SubmitFunction = () => {
		open = '';
		return async ({ update }) => update({ reset: false });
	};
	const catName = $derived(categories.find((c) => c.id === task.category_id)?.name ?? 'No category');
	const mins = $derived(task.estimate_minutes ?? null);
	const timeLabel = $derived(mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60}` : ''}` : `${mins} min`) : '');
</script>

<div class="tools">
	<RankFlag id={task.id} rank={task.rank} title={task.title} {query} />
	<button type="button" class="set" onclick={() => toggle('cat')} aria-expanded={open === 'cat'} title="Category: {catName}" aria-label="Category {catName}: {task.title}"><Icon name="tag" size={16} /></button>
	<button type="button" class:set={!!task.due_date} onclick={() => toggle('date')} aria-expanded={open === 'date'} title={task.due_date ? `Due ${shortDate(task.due_date)}` : 'Due date'} aria-label="Due date: {task.title}"><Icon name="calendar" size={16} />{#if task.repeat_kind}<small>↻</small>{/if}</button>
	<button type="button" class="time" class:set={!!mins} onclick={() => toggle('time')} aria-expanded={open === 'time'} title={mins ? `Time needed: ${timeLabel}` : 'Time needed'} aria-label="Time needed: {task.title}"><Icon name="timer" size={16} />{#if timeLabel}<small>{timeLabel}</small>{/if}</button>
	<button type="button" onclick={onedit} aria-expanded={editing} title="Edit everything" aria-label="Edit: {task.title}"><Icon name="pen" size={16} /></button>
	<form method="POST" action={act('remove')} use:enhance={remove}>
		<input type="hidden" name="id" value={task.id} />
		<button class="bin" title="Delete" aria-label="Delete: {task.title}"><Icon name="bin" size={16} /></button>
	</form>
</div>

{#if open}
	<form method="POST" action={act('update')} use:enhance={saved} class="pop">
		<input type="hidden" name="id" value={task.id} />
		{#if open === 'cat'}
			<CategoryPicker key="{task.id}-q" {categories} {used} selected={task.category_id} autoSubmit />
		{:else if open === 'date'}
			<DateRepeat due={task.due_date} repeatKind={task.repeat_kind} repeatDays={task.repeat_days} custom={task} />
			<button>Save</button>
		{:else}
			<WheelPicker name="estimate_minutes" mode="duration" value={mins} label="Time needed" />
			<button>Save</button>
		{/if}
	</form>
{/if}

<style>
	.tools { display: flex; align-items: center; margin-left: auto; flex: none; }
	.tools form { display: contents; }
	.tools button {
		display: inline-flex; align-items: center; justify-content: center; gap: 0.15rem; min-width: 1.45rem; height: 1.9rem; padding: 0 0.1rem;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.tools button.set { color: var(--text); }
	.tools button.bin { color: var(--danger); }
	.tools button[aria-expanded='true'] { background: var(--line); color: var(--text); }
	@media (min-width: 900px) { .tools button { min-width: 2.3rem; height: 2.4rem; } }
	@media (max-width: 600px) { .tools button { min-width: 2rem; height: 2rem; } }
	.tools small { font-size: 0.75rem; font-variant-numeric: tabular-nums; }
	.pop { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.4rem 0 0.2rem; }
	.pop > button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.7rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
</style>
