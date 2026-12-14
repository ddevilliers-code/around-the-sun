<script lang="ts">
	// Batch Q-2: search. One box; results in groups; each one is a link to where it lives.
	// Yours only (the database's per-person rules), read-only, no AI and nothing sent anywhere.
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import { SEARCH_MAX, SEARCH_PER_GROUP } from '#lib/search.ts';

	let { data } = $props();
	const total = $derived(data.groups.reduce((n, g) => n + g.hits.length, 0));
</script>

<svelte:head><title>Search · Around the Sun</title></svelte:head>

<main>
	<h1>Search</h1>
	<form method="GET" action="/search" role="search" class="box">
		<!-- svelte-ignore a11y_autofocus -->
		<input type="search" name="q" value={data.q} maxlength={SEARCH_MAX} placeholder="Tasks, events, recipes, invoices…" aria-label="Search your things" autofocus={!data.q} data-no-voice />
		<button>Search</button>
	</form>
	<LoadProblem items={data.couldNotLoad} />

	{#if data.tooShort}
		<p class="small">Type at least two letters.</p>
	{:else if !data.q}
		<p class="small">Finds your tasks, calendar events, habits, goals, recipes, pantry and shopping list, invoices, bills and budget lines by the words in their names. Only yours. Nothing you type here is kept or sent anywhere.</p>
	{:else if !total}
		<p class="small">Nothing of yours has “{data.q}” in its name.</p>
	{:else}
		<p class="small">{total} found for “{data.q}”.</p>
		{#each data.groups as g (g.key)}
			<section aria-label={g.label}>
				<h3>{g.label} <span class="n">{g.hits.length}{g.hits.length === SEARCH_PER_GROUP ? '+' : ''}</span></h3>
				<ul>
					{#each g.hits as h, i (i)}
						<li><a href={h.href}><span class="title">{h.title}</span>{#if h.note}<span class="note">{h.note}</span>{/if}</a></li>
					{/each}
				</ul>
				{#if g.hits.length === SEARCH_PER_GROUP}<p class="small">Showing the first {SEARCH_PER_GROUP}. Add a word to narrow it.</p>{/if}
			</section>
		{/each}
	{/if}
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.25rem; }
	h1 { font-size: 1.4rem; margin: 0.5rem 0; }
	.box { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
	.box input { flex: 1; min-width: 0; box-sizing: border-box; font: inherit; padding: 0.6rem; min-height: 2.75rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); color: var(--text); }
	.box button { min-height: 2.75rem; padding: 0 1rem; font: inherit; font-weight: 600; cursor: pointer; color: var(--on-accent); background: var(--accent); border: 1px solid var(--accent); border-radius: var(--radius); }
	.small { font-size: 0.85rem; color: var(--muted); }
	h3 { font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); margin: 1rem 0 0.3rem; }
	.n { font-family: var(--font-mono); color: var(--text); }
	ul { list-style: none; margin: 0; padding: 0; }
	li { border-bottom: 1px solid var(--line); }
	li a { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.1rem 0.6rem; min-height: 2.75rem; padding: 0.5rem 0; box-sizing: border-box; color: var(--text); text-decoration: none; }
	li a:hover .title { color: var(--accent-text); }
	.title { overflow-wrap: anywhere; }
	.note { font-size: 0.8rem; color: var(--muted); }
</style>
