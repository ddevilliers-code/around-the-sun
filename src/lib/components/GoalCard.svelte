<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { shortDate } from '#lib/days.ts';
	import GoalForm from './GoalForm.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		goal: {
			id: string;
			title: string;
			level: string;
			category_id: string;
			parent_id: string | null;
			target_date: string;
			status: string;
			parentTitle: string | null;
			misses: number;
			progress: { parts: string[]; allTasksDone: boolean; percent: number | null };
		};
		today: string;
		categories: { id: string; name: string }[];
		levels: readonly { value: string; label: string; defaultDate: string }[];
		parents: { id: string; title: string; level: string }[];
		/** Called when "Reached it" is pressed, for the celebration. */
		onreach: () => void;
	}
	let { goal, today, categories, levels, parents, onreach }: Props = $props();

	let open = $state<'' | 'edit' | 'date'>('');
	let leaving = $state(false);
	const categoryName = $derived(categories.find((c) => c.id === goal.category_id)?.name ?? '');

	const reach: SubmitFunction = () => {
		leaving = true;
		onreach();
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				leaving = false;
			}
		};
	};
	const leave: SubmitFunction = () => {
		leaving = true;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				leaving = false;
			}
		};
	};
	const save: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') open = '';
	};
</script>

{#if !leaving}
	<li data-hit={goal.id} class:missed={goal.status === 'missed'}>
		<!-- The key information on one line; small icons beside it; editing opens underneath. -->
		<div class="line">
			<div class="text">
				<span class="title">{goal.title}</span>
				<span class="meta">
					<span class="by">{goal.status === 'missed' ? 'missed · was due' : 'by'} {shortDate(goal.target_date)}</span>
					· {categoryName}{goal.parentTitle ? ` · part of “${goal.parentTitle}”` : ''}{goal.misses
						? ` · missed ${goal.misses} time${goal.misses === 1 ? '' : 's'} before`
						: ''}
				</span>
			</div>
			<div class="icons">
				<form method="POST" action="?/reach" use:enhance={reach}>
					<input type="hidden" name="id" value={goal.id} />
					<button class="reach" title="Reached it" aria-label="Reached it: {goal.title}">🎉</button>
				</form>
				{#if goal.status === 'missed'}
					<button type="button" title="New date" aria-label="New date: {goal.title}" aria-expanded={open === 'date'} onclick={() => (open = open === 'date' ? '' : 'date')}><Icon name="calendar" /></button>
				{/if}
				<button type="button" title="Edit" aria-label="Edit: {goal.title}" aria-expanded={open === 'edit'} onclick={() => (open = open === 'edit' ? '' : 'edit')}><Icon name="pen" /></button>
			</div>
		</div>
		{#if goal.progress.percent !== null}
			<div class="bar" aria-hidden="true"><span style="width: {goal.progress.percent}%"></span></div>
			<div class="meta">{goal.progress.parts.join(' · ')}</div>
		{:else}
			<div class="meta quiet">Nothing linked yet. Link tasks or habits to it from their edit box.</div>
		{/if}
		{#if goal.progress.allTasksDone && goal.status === 'active'}
			<p class="ask">All linked tasks are done. Reached it? Tap 🎉.</p>
		{/if}

		{#if open === 'date'}
			<form method="POST" action="?/newDate" use:enhance={save} class="inline">
				<input type="hidden" name="id" value={goal.id} />
				<input type="date" name="target_date" min={today} required aria-label="New date" />
				<button>Set new date</button>
			</form>
		{:else if open === 'edit'}
			<form method="POST" action="?/update" use:enhance={save} class="edit">
				<input type="hidden" name="id" value={goal.id} />
				<GoalForm {categories} {levels} {parents} {goal} />
				<div class="btns">
					<button class="dark">Save</button>
					<button formaction="?/letGo" class="plain" onclick={() => (leaving = true)}>Let go</button>
					<button type="button" class="plain" onclick={() => (open = '')}>Close</button>
				</div>
			</form>
		{/if}
	</li>
{/if}

<style>
	li { list-style: none; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.line { display: flex; align-items: center; gap: 0.5rem; }
	.text { flex: 1; min-width: 0; display: grid; }
	.title { font-weight: 600; overflow-wrap: anywhere; }
	.meta { font-size: 0.78rem; color: var(--muted); margin-top: 0.1rem; }
	li.missed .by { color: var(--danger); }
	.quiet { font-style: italic; }
	.bar { height: 0.35rem; background: var(--line); border-radius: var(--radius); margin-top: 0.35rem; overflow: hidden; }
	.bar span { display: block; height: 100%; background: var(--accent); transition: width 0.4s ease; }
	.ask { margin: 0.3rem 0 0; font-size: 0.85rem; color: var(--accent-text); font-weight: 600; }
	.icons { display: flex; align-items: center; gap: 0.1rem; flex: none; }
	.icons button { display: grid; place-items: center; width: 2rem; height: 2rem; padding: 0; border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer; }
	.icons button.reach { font-size: 1rem; }
	.icons button[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.inline { display: flex; gap: 0.4rem; align-items: center; margin-top: 0.4rem; flex-wrap: wrap; }
	.edit { display: grid; gap: 0.5rem; margin-top: 0.5rem; }
	.btns { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	button, input { font: inherit; font-size: 0.85rem; }
	.inline button, .btns button { padding: 0.35rem 0.7rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.btns button.dark { background: var(--accent); }
	.btns button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	input { padding: 0.3rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
</style>
