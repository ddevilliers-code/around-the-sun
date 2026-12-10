<script lang="ts">
	// The Dev tab (batch K-0, Dave, 4 Dec 2026; K-1, 6 Dec 2026: headings only, four sections,
	// Build buttons and batches). Ask for changes to the app; see how each one is going.
	// Buttons here can never approve anything: "Build" only queues a card for Claude;
	// plans and "ship it" are only ever approved in the Claude app chat.
	import { enhance } from '$app/forms';
	import { addForm } from '#lib/forms.ts';
	import type { SubmitFunction } from '$app/forms';
	import { SvelteSet } from 'svelte/reactivity';
	import type { PageProps } from './$types';
	import Notice from '#lib/components/Notice.svelte';
	import {
		CAN_QUEUE,
		GROUP_OF,
		KIND_LABELS,
		MAX_BATCH,
		MAX_REPORT,
		MAX_REQUEST,
		NEEDS_DAVE,
		REQUEST_KINDS,
		STATUSES,
		STATUS_LABELS,
		STATUS_SHORT,
		subjectOf,
		type Card,
		type Group
	} from '#lib/dev-board.ts';

	let { data, form }: PageProps = $props();

	const cards = $derived(data.cards ?? []);
	const inGroup = (g: Group) => cards.filter((c) => GROUP_OF[c.status] === g);
	const planned = $derived(inGroup('planned'));
	const inProgress = $derived(inGroup('in-progress'));
	// Done reads like a history: oldest first.
	const done = $derived([...inGroup('done')].reverse());
	const parked = $derived(inGroup('parked'));

	/** Which cards are open, and which are ticked for a batch (this page only). */
	const opened = new SvelteSet<string>();
	const ticked = new SvelteSet<string>();
	const toggle = (set: SvelteSet<string>, id: string) => (set.has(id) ? set.delete(id) : set.add(id));
	const canQueue = (c: Card) => CAN_QUEUE.includes(c.status);

	// Drop ticks for cards that can't be queued any more (queued, deleted…).
	$effect(() => {
		const ok = new Set(cards.filter(canQueue).map((c) => c.id));
		for (const id of ticked) if (!ok.has(id)) ticked.delete(id);
	});

	/** "Saved ✓" (or why not) next to the Save button of the card you saved. */
	let saved = $state<{ id: string; message: string; ok: boolean } | null>(null);
	const saveCard =
		(id: string): SubmitFunction =>
		() => {
			saved = null;
			return async ({ result, update }) => {
				await update({ reset: false });
				const message = (result.type === 'success' || result.type === 'failure') && typeof result.data?.message === 'string' ? result.data.message : 'Could not save that card. Try again.';
				saved = { id, message, ok: result.type === 'success' };
			};
		};

	/** After "Build these together", clear the ticks. */
	const queueMany: SubmitFunction = () => async ({ result, update }) => {
		await update();
		if (result.type === 'success') ticked.clear();
	};

	const batchName = () =>
		'Batch ' + new Date().toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
	const day = (iso: string) => new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

{#snippet card(c: Card)}
	{@const open = opened.has(c.id)}
	<article class:attention={NEEDS_DAVE.includes(c.status)} class:open>
		<div class="head">
			{#if canQueue(c)}
				<input type="checkbox" class="tick" aria-label="Tick “{subjectOf(c.text)}” for a batch" checked={ticked.has(c.id)} onchange={() => toggle(ticked, c.id)} />
			{:else}
				<span class="tick-space" aria-hidden="true"></span>
			{/if}
			<button type="button" class="subject" aria-expanded={open} onclick={() => toggle(opened, c.id)}>
				<span class="arrow" aria-hidden="true">{open ? '▾' : '▸'}</span>
				<span class="words">{subjectOf(c.text)}</span>
				<span class="tag" class:hot={NEEDS_DAVE.includes(c.status)}>{STATUS_SHORT[c.status]}</span>
			</button>
			{#if canQueue(c)}
				<form method="POST" action="?/queue" use:enhance={addForm}>
					<input type="hidden" name="id" value={c.id} />
					<button class="build" title="Ask Claude to plan this one">Build</button>
				</form>
			{:else if c.status === 'queued'}
				<form method="POST" action="?/unqueue" use:enhance={addForm}>
					<input type="hidden" name="id" value={c.id} />
					<button class="build plain" title="Take it off the queue">Not now</button>
				</form>
			{/if}
		</div>

		{#if open}
			<div class="body">
				<p class="text">{c.text}</p>
				<p class="meta">
					{KIND_LABELS[c.kind]} · <strong>{STATUS_LABELS[c.status]}</strong> · made {day(c.created_at)}{#if c.batch}
						· {c.batch}{/if}
				</p>
				{#if c.report}<p class="report">{c.report}</p>{/if}
				{#if c.test_url}<p><a href={c.test_url} target="_blank" rel="noopener noreferrer">Open test version ↗</a></p>{/if}

				<div class="row">
					{#if c.status !== 'parked'}
						<form method="POST" action="?/park" use:enhance={addForm}>
							<input type="hidden" name="id" value={c.id} />
							<button class="plain">Park</button>
						</form>
					{/if}
					<form method="POST" action="?/remove" use:enhance={addForm}>
						<input type="hidden" name="id" value={c.id} />
						<button class="plain">Delete</button>
					</form>
				</div>

				<details class="edit">
					<summary>Edit</summary>
					<form method="POST" action="?/update" use:enhance={saveCard(c.id)} class="grid">
						<input type="hidden" name="id" value={c.id} />
						<label>Request <textarea name="text" rows="3" maxlength={MAX_REQUEST} required>{c.text}</textarea></label>
						<label>Kind
							<select name="kind" value={c.kind}>
								{#each REQUEST_KINDS as k (k)}<option value={k}>{KIND_LABELS[k]}</option>{/each}
							</select>
						</label>
						<label>Status
							<select name="status" value={c.status}>
								{#each STATUSES as s (s)}<option value={s}>{STATUS_LABELS[s]}</option>{/each}
							</select>
						</label>
						<label>Report <textarea name="report" rows="4" maxlength={MAX_REPORT}>{c.report}</textarea></label>
						<label>Test version link <input name="test_url" type="url" value={c.test_url} placeholder="https://….vercel.app" /></label>
						<div class="row save">
							<button>Save</button>
							{#if saved?.id === c.id}<span class="saved" class:bad={!saved.ok} role="status">{saved.message}</span>{/if}
						</div>
					</form>
				</details>
			</div>
		{/if}
	</article>
{/snippet}

{#snippet section(title: string, list: Card[], startOpen: boolean, empty: string)}
	<details class="section" open={startOpen}>
		<summary><h2>{title}</h2><span class="count">{list.length}</span></summary>
		{#each list as c (c.id)}{@render card(c)}{:else}<p class="small">{empty}</p>{/each}
	</details>
{/snippet}

<main class:has-bar={ticked.size > 0}>
	<h1>Dev</h1>
	<p class="small">
		Tap a heading to open it. <strong>Build</strong> asks Claude to plan that card; tick several and build them together as one batch. <strong>Buttons here can’t approve anything:</strong>
		approve plans and say “ship it” in the Claude app.
	</p>

	<Notice {form} />

	<form method="POST" action="?/add" use:enhance={addForm} class="new">
		<label for="new-request">New request</label>
		<textarea id="new-request" name="text" rows="2" maxlength={MAX_REQUEST} required placeholder="e.g. “Food: make the Save button bigger”"></textarea>
		<div class="row">
			<button name="kind" value="later" class="plain">Add to do-later</button>
			<button name="kind" value="build">Build this</button>
		</div>
	</form>

	{#if data.cards === null}
		<p class="warn">Couldn’t load the board just now. Nothing is lost; try again in a moment.</p>
	{:else}
		{@render section('Planned', planned, true, 'Nothing planned.')}
		{@render section('In progress', inProgress, true, 'Nothing being built right now.')}
		{@render section('Done', done, false, 'Nothing yet.')}
		{@render section('Parked', parked, false, 'Nothing parked.')}
	{/if}
</main>

{#if ticked.size > 0}
	<form method="POST" action="?/queueMany" use:enhance={queueMany} class="bar">
		{#each [...ticked] as id (id)}<input type="hidden" name="ids" value={id} />{/each}
		<input type="hidden" name="batch" value={batchName()} />
		<span>{ticked.size} ticked{ticked.size > MAX_BATCH ? ` (max ${MAX_BATCH})` : ''}</span>
		<button type="button" class="plain" onclick={() => ticked.clear()}>Clear</button>
		<button disabled={ticked.size > MAX_BATCH}>Build these together ({ticked.size})</button>
	</form>
{/if}

<style>
	main { max-width: 40rem; margin: 2rem auto 4rem; padding: 0 1.5rem; font-family: var(--font-mono); }
	main.has-bar { padding-bottom: 5rem; }
	h1 { font-family: var(--font); }
	.section { margin-top: 1.25rem; }
	.section > summary { display: flex; align-items: center; gap: 0.6rem; cursor: pointer; min-height: 2.75rem; list-style: none; }
	.section > summary::-webkit-details-marker { display: none; }
	.section > summary::before { content: '▸'; color: var(--muted); }
	.section[open] > summary::before { content: '▾'; }
	.section h2 { margin: 0; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.1em; }
	.count { font-size: 0.8rem; color: var(--muted); }
	article { border: 1px solid var(--line); border-radius: var(--radius); margin-bottom: 0.4rem; background: var(--panel); }
	.head { display: flex; align-items: center; gap: 0.4rem; padding: 0.15rem 0.4rem; }
	.tick { width: 1.4rem; height: 1.4rem; margin: 0 0.35rem; flex: none; accent-color: var(--accent); }
	.tick-space { width: 2.1rem; flex: none; }
	.subject { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding: 0.35rem 0.25rem; background: none; color: var(--text); border: none; text-align: left; font-family: var(--font); cursor: pointer; }
	.arrow { color: var(--muted); flex: none; }
	.words { flex: 1; min-width: 0; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; line-height: 1.3; }
	article.open .words { display: block; }
	.tag { flex: none; font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.1rem 0.35rem; }
	.tag.hot { color: var(--text); border-color: currentColor; }
	.build { min-height: 2.5rem; padding: 0 0.75rem; flex: none; }
	.body { padding: 0 1rem 0.75rem 2.9rem; }
	.text { margin: 0.25rem 0 0.35rem; white-space: pre-wrap; font-family: var(--font); }
	.meta { margin: 0 0 0.5rem; font-size: 0.8rem; color: var(--muted); }
	.meta strong { color: var(--text); font-weight: 500; }
	.report { margin: 0 0 0.5rem; padding: 0.5rem 0.7rem; border-left: 2px solid var(--line); font-size: 0.85rem; white-space: pre-wrap; }
	.edit summary { cursor: pointer; color: var(--muted); font-size: 0.8rem; min-height: 2.5rem; display: flex; align-items: center; }
	.new { display: grid; gap: 0.5rem; margin-top: 1rem; }
	.new label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.1em; }
	.grid { display: grid; gap: 0.6rem; margin: 0.5rem 0; }
	.grid label { display: grid; gap: 0.25rem; font-size: 0.8rem; color: var(--muted); }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
	.save { margin-top: 0.25rem; }
	.saved { font-size: 0.9rem; color: var(--text); }
	.saved.bad { color: var(--danger); }
	textarea, input:not([type='checkbox']), select { font: inherit; font-family: var(--font); padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); color: var(--text); box-sizing: border-box; width: 100%; }
	button { font: inherit; min-height: 2.75rem; padding: 0 0.9rem; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	button.plain { background: none; color: var(--text); border: 1px solid var(--line); }
	button:disabled { opacity: 0.5; cursor: default; }
	.bar { position: fixed; left: 0; right: 0; bottom: calc(4.5rem + env(safe-area-inset-bottom)); margin: 0 auto; max-width: 40rem; display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.75rem; background: var(--panel); border: 1px solid var(--accent); border-radius: var(--radius); font-family: var(--font-mono); font-size: 0.85rem; z-index: 20; box-sizing: border-box; }
	.bar span { flex: 1; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.warn { color: var(--danger); }
</style>
