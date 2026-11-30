<script lang="ts">
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { fade } from 'svelte/transition';
	import Notice from '#lib/components/Notice.svelte';
	import { rankLabel } from '#lib/ranking.ts';
	import SortChips from '#lib/components/SortChips.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Items leave the list straight away when moved or deleted.
	let gone = $state<Record<string, true>>({});
	const leave = (id: string) => instant(() => (gone[id] = true), () => delete gone[id]);
	const quiet = instant(() => {}, () => {});
	const left = $derived(data.leftovers.filter((t) => !gone[t.id]));

	// Step 1, one item at a time. Skip leaves it unsorted for another night.
	let skipped = $state<Record<string, true>>({});
	const toSort = $derived(data.unsorted.filter((t) => !gone[t.id] && !skipped[t.id]));
	const current = $derived(toSort[0] ?? null);
</script>

<main>
	<p><a href="/plan">← Plan</a></p>
	<h1>Nightly review</h1>
	<ol class="steps">
		<li class:now={!!current}>Sort new items</li>
		<li class:now={!current}>Leftovers</li>
		<li>Plan tomorrow</li>
		<li>Load check</li>
		<li>Confirm</li>
	</ol>
	<Notice {form} />

	<section>
		<h2>1. Sort new items</h2>
		{#if current}
			<p class="small">{toSort.length} to go. Pick a category and a rank (the AI’s guess is already picked when it had one). A due date is optional.</p>
			{#key current.id}
				<form method="POST" action="?/update" use:enhance={leave(current.id)} class="sort-card" in:fade={{ duration: 150 }}>
					<input type="hidden" name="id" value={current.id} />
					<div class="title">{current.title}</div>
					{#if current.ai_suggestion?.question}<div class="q">? {current.ai_suggestion.question}</div>{/if}
					<SortChips key={current.id} categories={data.categories} suggestion={current.ai_suggestion} />
					<label class="date">Due date (optional) <input type="date" name="due_date" value={current.due_date ?? current.ai_suggestion?.due_date ?? ''} /></label>
					<div class="btns">
						<button>Save</button>
						<button type="button" class="plain" onclick={() => (skipped[current.id] = true)}>Skip for now</button>
					</div>
				</form>
			{/key}
		{:else}
			<p>{data.unsorted.length ? 'Done for tonight.' : 'Nothing new to sort. 🎉'}</p>
		{/if}
	</section>

	<section>
		<h2>2. Today’s leftovers</h2>
		{#if left.length === 0}
			<p>Nothing left over from today. 🎉</p>
		{:else}
			<p class="small">For each one: bump it up, reduce it, delete it, or move it straight to tomorrow. Anything you leave goes back to the Dump.</p>
			<ul>
				{#each left as t (t.id)}
					<li out:fade={{ duration: 200 }}>
						<div class="title">{t.title}</div>
						<div class="meta">{rankLabel(t.rank)}</div>
						<div class="btns">
							<form method="POST" action="?/shiftRank" use:enhance={quiet}>
								<input type="hidden" name="id" value={t.id} /><input type="hidden" name="direction" value="up" />
								<button class="plain">Bump up</button>
							</form>
							<form method="POST" action="?/shiftRank" use:enhance={quiet}>
								<input type="hidden" name="id" value={t.id} /><input type="hidden" name="direction" value="down" />
								<button class="plain">Reduce</button>
							</form>
							<form method="POST" action="?/planOn" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} /><input type="hidden" name="day" value="tomorrow" />
								<button>Tomorrow</button>
							</form>
							<form method="POST" action="?/remove" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} />
								<button class="plain danger">Delete</button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<a class="next" href="/plan?day=tomorrow">Next: plan tomorrow →</a>
	<p class="small">On the next screen, bump things across from the Dump, crown the frog, watch the load check, then press Confirm tomorrow.</p>
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
	.steps { display: flex; gap: 0.75rem; padding: 0; list-style: none; font-size: 0.85rem; color: var(--muted); flex-wrap: wrap; }
	.steps li { border: none; padding: 0; }
	.steps li::before { content: '○ '; }
	.steps .now { color: var(--text); font-weight: 600; }
	.steps .now::before { content: '● '; }
	ul { padding: 0; margin: 0; }
	li { list-style: none; padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
	.title { font-weight: 500; }
	.meta, .small { font-size: 0.85rem; color: var(--muted); }
	.btns { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.4rem; }
	button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.7rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	button.danger { color: var(--danger); border-color: var(--danger); }
	.sort-card { display: grid; gap: 0.4rem; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem; }
	.q { font-size: 0.85rem; font-style: italic; color: var(--text); }
	.date { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--muted); max-width: 12rem; }
	.date input { font: inherit; padding: 0.3rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
	section { margin-top: 1.25rem; }
	.next { display: block; margin-top: 1.5rem; text-align: center; padding: 0.7rem; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); text-decoration: none; font-weight: 600; }
</style>
