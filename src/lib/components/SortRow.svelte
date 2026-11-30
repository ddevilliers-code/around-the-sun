<script lang="ts">
	// One compact item in To sort: just the title, with a row of small icons.
	// The pulsing sort icon means "needs sorting": tap it to pick category and rank.
	// The flag shows the rank by colour (red time-sensitive, yellow important, green
	// less important); a faint flag is the AI's guess. Tap an icon to change just
	// that thing; it saves straight away. Once an item has a category and a rank it
	// moves to the ranked list.
	// On the Plan screen (narrow column) the icons sit under the title, and ← sorts
	// and moves it onto the day in one go.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { RANKS, rankLabel } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';
	import Icon from './Icon.svelte';
	import SortChips from './SortChips.svelte';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			estimate_minutes?: number | null;
			source?: 'voice' | 'paste' | null;
			ai_suggestion?: { category_id: string | null; rank: string | null; due_date: string | null; question: string | null; flags: string[] } | null;
		};
		categories: { id: string; name: string }[];
		/** Keeps the page's query when saving (e.g. "day=tomorrow&" on the Plan screen). */
		query?: string;
		/** Narrow column: icons under the title. */
		compact?: boolean;
		/** Plan screen: ← sorts it and puts it on this day. */
		bumpTo?: 'today' | 'tomorrow';
	}
	let { task, categories, query = '', compact = false, bumpTo }: Props = $props();

	const sug = $derived(task.ai_suggestion ?? null);
	let gone = $state(false);
	let doneNow = $state(false);
	// Values changed here, shown straight away while saving.
	let local = $state<{ category_id?: string | null; rank?: string | null; due_date?: string | null; title?: string }>({});
	let open = $state<'' | 'sort' | 'cat' | 'rank' | 'date' | 'edit' | 'bump'>('');

	const cat = $derived(local.category_id !== undefined ? local.category_id : task.category_id);
	const rank = $derived(local.rank !== undefined ? local.rank : task.rank);
	const due = $derived(local.due_date !== undefined ? local.due_date : task.due_date);
	const title = $derived(local.title ?? task.title);
	const catName = (id: string | null | undefined) => categories.find((c) => c.id === id)?.name ?? null;
	const canAccept = $derived(!!(cat ?? sug?.category_id) && !!(rank ?? sug?.rank) && !!sug);
	const act = (name: string) => `?${query}/${name}`;
	const shownRank = $derived(rank ?? sug?.rank ?? null);
	const catTitle = $derived(cat ? `Category: ${catName(cat)}` : sug?.category_id ? `Category (AI guess: ${catName(sug.category_id)})` : 'Category: not set');
	const rankTitle = $derived(rank ? `Rank: ${rankLabel(rank)}` : sug?.rank ? `Rank (AI guess: ${rankLabel(sug.rank)})` : 'Rank: not set');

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
		open = '';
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

{#snippet icons()}
	<div class="icons">
		<button type="button" class="sortme" onclick={() => toggle('sort')} title="Needs sorting: pick category and rank" aria-label="Needs sorting: {title}" aria-expanded={open === 'sort'}><span class="pulse"><Icon name="sort" /></span></button>
		{#if bumpTo}
			<button type="button" class="bump" onclick={() => toggle('bump')} title="Sort and move to {bumpTo}" aria-label="Sort and move to {bumpTo}: {title}" aria-expanded={open === 'bump'}>←</button>
		{/if}
		{#if canAccept}
			<form method="POST" action={act('acceptSuggestion')} use:enhance={hide}>
				<input type="hidden" name="id" value={task.id} />
				<button class="ok" title="Looks right: use the AI’s suggestions" aria-label="Looks right: {title}"><Icon name="check" /></button>
			</form>
		{/if}
		<button type="button" class:set={!!cat} class:guessed={!cat && !!sug?.category_id} onclick={() => toggle('cat')} title={catTitle} aria-label="{catTitle}. {title}" aria-expanded={open === 'cat'}><Icon name="tag" /></button>
		<button type="button" class="rank-{shownRank ?? 'none'}" class:set={!!rank} class:faint={!rank} onclick={() => toggle('rank')} title={rankTitle} aria-label="{rankTitle}. {title}" aria-expanded={open === 'rank'}><Icon name="flag" /></button>
		<button type="button" class:set={!!due} onclick={() => toggle('date')} title={due ? `Due ${shortDate(due)}` : sug?.due_date ? `Due date (AI guess: ${shortDate(sug.due_date)})` : 'Due date'} aria-label="Due date: {title}" aria-expanded={open === 'date'}><Icon name="calendar" /></button>
		<button type="button" onclick={() => toggle('edit')} title="Edit" aria-label="Edit: {title}" aria-expanded={open === 'edit'}><Icon name="pen" /></button>
		<form method="POST" action={act('remove')} use:enhance={hide}>
			<input type="hidden" name="id" value={task.id} />
			<button class="bin" title="Delete" aria-label="Delete: {title}"><Icon name="bin" /></button>
		</form>
	</div>
{/snippet}

{#if !gone}
	<li class:done={doneNow} class:compact>
		<div class="line">
			<form method="POST" action={act('tick')} use:enhance={tick} class="tick">
				<input type="hidden" name="id" value={task.id} />
				<button aria-label="Tick done: {title}">{doneNow ? '✓' : ''}</button>
			</form>

			<div class="text">
				<span class="title">{title}</span>
			</div>

			{#if !compact}{@render icons()}{/if}
		</div>

		{#if compact}{@render icons()}{/if}

		{#if open === 'sort'}
			<form method="POST" action={act('update')} use:enhance={saveField} class="pop ask">
				<input type="hidden" name="id" value={task.id} />
				{#if sug?.question}<p class="q">AI asks: {sug.question}</p>{/if}
				{#each sug?.flags ?? [] as f (f)}<p class="q">{f}</p>{/each}
				<SortChips key="{task.id}-s" {categories} suggestion={{ category_id: cat ?? sug?.category_id ?? null, rank: rank ?? sug?.rank ?? null }} compact />
				<button>Save</button>
			</form>
		{:else if open === 'bump' && bumpTo}
			<form method="POST" action={act('sortAndPlan')} use:enhance={hide} class="pop ask">
				<input type="hidden" name="id" value={task.id} />
				<input type="hidden" name="day" value={bumpTo} />
				<SortChips key={task.id} {categories} suggestion={{ category_id: cat ?? sug?.category_id ?? null, rank: rank ?? sug?.rank ?? null }} compact />
				<button>Sort and move to {bumpTo}</button>
			</form>
		{:else if open}
			<form method="POST" action={act('update')} use:enhance={saveField} class="pop">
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
					<label class="mins">
						Time (min)
						<input type="number" name="estimate_minutes" min="1" max="1440" value={task.estimate_minutes ?? ''} placeholder="30" />
					</label>
					<button>Save</button>
				{/if}
			</form>
		{/if}
	</li>
{/if}

<style>
	li { list-style: none; border-bottom: 1px solid var(--line); padding: 0.4rem 0; }
	li.compact { border-bottom-style: dashed; }
	.line { display: flex; align-items: center; gap: 0.5rem; }
	.tick button {
		width: 1.4rem; height: 1.4rem; border-radius: 0; border: 2px solid var(--muted);
		background: none; cursor: pointer; padding: 0; color: var(--accent-text); font-weight: 700; flex: none;
	}
	.text { flex: 1; min-width: 0; display: grid; }
	.title { font-weight: 500; overflow-wrap: anywhere; }
	.compact .title { font-size: 0.95rem; }
	li.done .title { text-decoration: line-through; color: var(--muted); }
	.q { font-style: italic; color: var(--text); font-size: 0.8rem; margin: 0; }
	.icons { display: flex; align-items: center; gap: 0; flex: none; }
	.compact .icons { flex-wrap: wrap; margin-top: 0.15rem; margin-left: -0.3rem; }
	.icons button {
		display: grid; place-items: center; width: 1.75rem; height: 1.9rem; padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer;
	}
	.compact .icons { flex-wrap: nowrap; }
	.compact .icons button { width: 1.32rem; }
	.compact .icons button.bump { width: 1.7rem; margin-right: 0.1rem; }
	.compact .icons :global(svg) { width: 16px; height: 16px; }
	.icons button.set { color: var(--text); }
	.icons button.guessed { color: var(--hot-text); }
	.icons button.ok { color: var(--accent-text); }
	.icons button.bin { color: var(--danger); }
	.icons button.sortme { color: var(--hot-text); }
	.icons button.sortme .pulse { display: grid; place-items: center; }
	.icons button.faint { opacity: 0.55; }
	.icons button.bump { background: var(--hot); color: var(--on-hot); font-weight: 700; font-size: 1rem; width: 2rem; margin-right: 0.2rem; }
	.icons button[aria-expanded='true'] { background: var(--line); }
	.icons button.bump[aria-expanded='true'] { background: var(--hot); outline: 2px solid var(--line); }
	.pop { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.4rem 0 0 1.9rem; }
	.compact .pop { margin-left: 0; }
	.pop.ask { display: grid; }
	.pop select, .pop input { font: inherit; font-size: 0.9rem; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); min-width: 0; }
	.pop input[name='title'] { flex: 1; min-width: 8rem; }
	.mins { display: grid; gap: 0.1rem; font-size: 0.75rem; color: var(--muted); }
	.mins input { width: 5rem; }
	.pop button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.7rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.pop button.plain { background: none; color: inherit; border: 1px solid var(--line); }
</style>
