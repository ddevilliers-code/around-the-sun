<script lang="ts">
	// One compact line in To sort: tick · title · category · rank · date · edit · delete.
	// Tap an icon to change just that thing; it saves straight away. Once an item has
	// a category and a rank it moves to the ranked list.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { RANKS, rankLabel } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';
	import Icon from './Icon.svelte';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			source?: 'voice' | 'paste' | null;
			ai_suggestion?: { category_id: string | null; rank: string | null; due_date: string | null; question: string | null; flags: string[] } | null;
		};
		categories: { id: string; name: string }[];
	}
	let { task, categories }: Props = $props();

	const sug = $derived(task.ai_suggestion ?? null);
	let gone = $state(false);
	let doneNow = $state(false);
	// Values changed here, shown straight away while saving.
	let local = $state<{ category_id?: string | null; rank?: string | null; due_date?: string | null; title?: string }>({});
	let open = $state<'' | 'cat' | 'rank' | 'date' | 'edit'>('');

	const cat = $derived(local.category_id !== undefined ? local.category_id : task.category_id);
	const rank = $derived(local.rank !== undefined ? local.rank : task.rank);
	const due = $derived(local.due_date !== undefined ? local.due_date : task.due_date);
	const title = $derived(local.title ?? task.title);
	const catName = (id: string | null | undefined) => categories.find((c) => c.id === id)?.name ?? null;
	const canAccept = $derived(!!(cat ?? sug?.category_id) && !!(rank ?? sug?.rank) && !!sug);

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
	const hide: SubmitFunction = () => {
		gone = true;
		return async ({ update }) => {
			await update({ reset: false });
			gone = false;
		};
	};
	const tick: SubmitFunction = () => {
		doneNow = true;
		return async ({ update }) => {
			await update({ reset: false });
			doneNow = false;
		};
	};
	const autoSubmit = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

{#if !gone}
	<li class:done={doneNow}>
		<div class="line">
			<form method="POST" action="?/tick" use:enhance={tick} class="tick">
				<input type="hidden" name="id" value={task.id} />
				<button aria-label="Tick done: {title}">{doneNow ? '✓' : ''}</button>
			</form>

			<div class="text">
				<span class="title">{title}</span>
			</div>

			<div class="icons">
				{#if canAccept}
					<form method="POST" action="?/acceptSuggestion" use:enhance={hide}>
						<input type="hidden" name="id" value={task.id} />
						<button class="ok" title="Looks right: use the AI’s suggestions" aria-label="Looks right: {title}"><Icon name="check" /></button>
					</form>
				{/if}
				<button type="button" class:set={!!cat} class:guessed={!cat && !!sug?.category_id} onclick={() => toggle('cat')} title="Category" aria-label="Category: {title}" aria-expanded={open === 'cat'}><Icon name="tag" /></button>
				<button type="button" class:set={!!rank} class:guessed={!rank && !!sug?.rank} onclick={() => toggle('rank')} title="Rank" aria-label="Rank: {title}" aria-expanded={open === 'rank'}><Icon name="flag" /></button>
				<button type="button" class:set={!!due} onclick={() => toggle('date')} title="Due date" aria-label="Due date: {title}" aria-expanded={open === 'date'}><Icon name="calendar" /></button>
				<button type="button" onclick={() => toggle('edit')} title="Edit" aria-label="Edit: {title}" aria-expanded={open === 'edit'}><Icon name="pen" /></button>
				<form method="POST" action="?/remove" use:enhance={hide}>
					<input type="hidden" name="id" value={task.id} />
					<button class="bin" title="Delete" aria-label="Delete: {title}"><Icon name="bin" /></button>
				</form>
			</div>
		</div>

		<div class="meta">
					{#if cat}<span>{catName(cat)}</span>{:else if sug?.category_id}<span class="guess">{catName(sug.category_id)}?</span>{/if}
					{#if rank}<span>{rankLabel(rank)}</span>{:else if sug?.rank}<span class="guess">{rankLabel(sug.rank)}?</span>{/if}
					{#if due}<span>due {shortDate(due)}</span>{:else if sug?.due_date}<span class="guess">due {shortDate(sug.due_date)}?</span>{/if}
					{#each sug?.flags ?? [] as f (f)}<span class="flag">{f}</span>{/each}
					{#if sug?.question}<span class="q">? {sug.question}</span>{/if}
		</div>
		{#if open}
			<form method="POST" action="?/update" use:enhance={saveField} class="pop">
				<input type="hidden" name="id" value={task.id} />
				{#if open === 'cat'}
					<select name="category_id" onchange={autoSubmit} aria-label="Category">
						<option value="" disabled selected={!(cat ?? sug?.category_id)}>Pick a category…</option>
						{#each categories as c (c.id)}<option value={c.id} selected={c.id === (cat ?? sug?.category_id)}>{c.name}</option>{/each}
					</select>
					{#if !cat && sug?.category_id}<button>Use {catName(sug.category_id)}</button>{/if}
				{:else if open === 'rank'}
					<select name="rank" onchange={autoSubmit} aria-label="Rank">
						<option value="" disabled selected={!(rank ?? sug?.rank)}>Pick a rank…</option>
						{#each RANKS as r (r.value)}<option value={r.value} selected={r.value === (rank ?? sug?.rank)}>{r.label}</option>{/each}
					</select>
					{#if !rank && sug?.rank}<button>Use {rankLabel(sug.rank)}</button>{/if}
				{:else if open === 'date'}
					<input type="date" name="due_date" value={due ?? sug?.due_date ?? ''} aria-label="Due date" />
					<button>Save</button>
					{#if due}
						<button
							class="plain"
							onclick={(e) => {
								const input = e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="due_date"]');
								if (input) input.value = '';
							}}>No date</button>
					{/if}
				{:else if open === 'edit'}
					<input name="title" value={title} maxlength="200" required aria-label="Title" />
					<button>Save</button>
				{/if}
			</form>
		{/if}
	</li>
{/if}

<style>
	li { list-style: none; border-bottom: 1px solid var(--line); padding: 0.4rem 0; }
	.line { display: flex; align-items: center; gap: 0.5rem; }
	.tick button {
		width: 1.4rem; height: 1.4rem; border-radius: 0; border: 2px solid var(--muted);
		background: none; cursor: pointer; padding: 0; color: var(--accent-text); font-weight: 700; flex: none;
	}
	.text { flex: 1; min-width: 0; display: grid; }
	.title { font-weight: 500; overflow-wrap: anywhere; }
	li.done .title { text-decoration: line-through; color: var(--muted); }
	.meta { display: flex; flex-wrap: wrap; gap: 0 0.5rem; font-size: 0.75rem; color: var(--muted); margin: 0.1rem 0 0 1.9rem; }
	.meta:empty { display: none; }
	.guess { font-style: italic; color: var(--hot-text); }
	.flag { color: var(--hot-text); }
	.q { font-style: italic; color: var(--text); }
	.icons { display: flex; align-items: center; gap: 0; flex: none; }
	.icons button {
		display: grid; place-items: center; width: 1.75rem; height: 1.9rem; padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.icons button.set { color: var(--text); }
	.icons button.guessed { color: var(--hot-text); }
	.icons button.ok { color: var(--accent-text); }
	.icons button.bin { color: var(--danger); }
	.icons button[aria-expanded='true'] { background: var(--line); }
	.pop { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.4rem 0 0 1.9rem; }
	.pop select, .pop input { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); min-width: 0; }
	.pop input[name='title'] { flex: 1; }
	.pop button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.7rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.pop button.plain { background: none; color: inherit; border: 1px solid var(--line); }
</style>
