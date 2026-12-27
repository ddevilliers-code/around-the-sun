<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch Q-2: search. One box; results in groups; each one is a link to where it lives.
	// Yours only (the database's per-person rules), read-only, no AI and nothing sent anywhere.
	// Batch Y-1: the app's own places come first ("Go to"), each result opens the thing itself,
	// bank transactions are searched too, and the box offers suggestions while you type.
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { SEARCH_PER_GROUP } from '#lib/search.ts';
	import { placeHref } from '#lib/search-places.ts';

	let { data } = $props();
	const total = $derived(data.groups.reduce((n, g) => n + g.hits.length, 0));
</script>

<svelte:head><title>Search · Around the Sun</title></svelte:head>

<main class="page">
	<PageHead title="Search" />
	<SearchBox where="page" value={data.q} placeholder="Search, or type to add" autofocus={!data.q} />
	<LoadProblem items={data.couldNotLoad} />

	{#if data.tooShort}
		<p class="small">Type at least two letters.</p>
	{:else if !data.q}
		<p class="small">Finds the app’s own pages (try “invoices”, “tax” or “alerts”), and your tasks, calendar events, habits, goals, recipes, pantry and shopping list, invoices, bills, budget lines and bank transactions by the words in them. Only yours. Nothing you type here is kept or sent anywhere, unless you press “Add … to the dump” at the end of the list: that saves your words as a task to sort.</p>
	{:else}
		{#if total}<p class="small">{total} of yours found for “{data.q}”. Each one opens the thing itself.</p>{:else}<p class="small">Nothing of yours has “{data.q}” in it.</p>{/if}
		<!-- Batch Z-3: each group is a card; they sit side by side where there's room. -->
		<div class="found">
		{#if data.places.length}
			<section aria-label="Go to">
				<h3>Go to</h3>
				<ul>
					{#each data.places as p (p.name + p.page + (p.fold ?? ''))}
						<li><a href={placeHref(p)}><span class="title">{p.name}</span>{#if p.within}<span class="note">{p.within}</span>{/if}</a></li>
					{/each}
				</ul>
			</section>
		{/if}
			{#each data.groups as g (g.key)}
				<section aria-label={g.label}>
					<h3>{g.label} <span class="n">{g.hits.length}{g.hits.length === SEARCH_PER_GROUP ? '+' : ''}</span></h3>
					<ul>
						{#each g.hits as h, i (i)}
							<li>
								<a href={h.href}>
									<span class="title">{#if h.flagged}<span class="flag" title="This bank text contained instructions. They were ignored: it’s just a description.">⚠</span>{/if}{h.title}</span>
									{#if h.note}<span class="note">{h.note}</span>{/if}
								</a>
							</li>
						{/each}
					</ul>
					{#if g.hits.length === SEARCH_PER_GROUP}<p class="small">Showing the first {SEARCH_PER_GROUP}. Add a word to narrow it.</p>{/if}
				</section>
			{/each}
		</div>
	{/if}
</main>

<style>
	.small { font-size: var(--t-body); color: var(--muted); }
	.found { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr)); gap: var(--gap-3); align-items: start; }
	section { min-width: 0; padding: 0.35rem 1rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	h3 { font-family: var(--font-mono); font-size: var(--t-label); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); margin: 0.4rem 0 0.2rem; }
	.n { font-family: var(--font-mono); color: var(--text); }
	ul { list-style: none; margin: 0; padding: 0; }
	li { border-bottom: 1px solid var(--line); }
	li:last-child { border-bottom: 0; }
	li a { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.1rem 0.6rem; min-height: var(--ctl-lg); padding: 0.5rem 0; box-sizing: border-box; color: var(--text); text-decoration: none; }
	li a:hover .title { color: var(--accent-text); }
	.title { overflow-wrap: anywhere; }
	.note { font-size: var(--t-small); color: var(--muted); }
	.flag { margin-right: 0.3rem; }
</style>
