<script lang="ts">
	// The food list (batch N-0): about 1,600 foods from the Australian Food Composition Database,
	// searched on the server (the list isn't sent to your phone). Figures per 100 g and per
	// common serving. Source and date on every food, as CLAUDE.md §8 asks.
	import type { Food } from '#lib/server/food-list.ts';

	interface Props {
		list: {
			foods: (Food & { servingKcal: number | null })[];
			total: number;
			page: number;
			perPage: number;
			groups: string[];
			q: string;
			group: string;
			highProtein: boolean;
			lowCal: boolean;
			letter: string;
			source: { afcd: { name: string; url: string; readOn: string }; measures: { name: string; url: string; readOn: string }; attribution: string; licence: string; kcalComputed: boolean };
		};
	}
	let { list }: Props = $props();
	const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
	const num = (v: number | null, unit = 'g') => (v === null ? '—' : `${v}${unit}`);
	const pages = $derived(Math.max(1, Math.ceil(list.total / list.perPage)));
	const linkFor = (over: Record<string, string>) => {
		const p = new URLSearchParams();
		const v = { fq: list.q, group: list.group, hp: list.highProtein ? '1' : '', lc: list.lowCal ? '1' : '', letter: list.letter, fp: '', ...over };
		for (const [k, x] of Object.entries(v)) if (x) p.set(k, x);
		return `?${p.toString()}#food-list`;
	};
</script>

<div id="food-list">
	<form method="GET" class="find" data-sveltekit-keepfocus data-sveltekit-noscroll>
		<input type="search" name="fq" value={list.q} placeholder="Search: banana, chicken breast, oats…" aria-label="Search the food list" />
		<select name="group" value={list.group} aria-label="Food group">
			<option value="">All food groups</option>
			{#each list.groups as g (g)}<option value={g}>{g}</option>{/each}
		</select>
		<label class="tick"><input type="checkbox" name="hp" value="1" checked={list.highProtein} /> High protein (20 g+)</label>
		<label class="tick"><input type="checkbox" name="lc" value="1" checked={list.lowCal} /> Low calorie (100 kcal or less)</label>
		{#if list.letter}<input type="hidden" name="letter" value={list.letter} />{/if}
		<button class="quiet">Search</button>
	</form>
	<nav class="az" aria-label="Jump to a letter">
		<a href={linkFor({ letter: '' })} class:on={!list.letter} data-sveltekit-noscroll>All</a>
		{#each LETTERS as l (l)}<a href={linkFor({ letter: l })} class:on={list.letter === l} data-sveltekit-noscroll>{l}</a>{/each}
	</nav>
	<p class="small">{list.total} food{list.total === 1 ? '' : 's'}{list.total > list.perPage ? `, page ${list.page + 1} of ${pages}` : ''}. Per 100 g unless it says a serving.</p>
	{#if list.foods.length}
		<ul class="foods">
			{#each list.foods as f (f.key)}
				<li>
					<div class="top">
						<span class="name">{f.name}</span>
						<span class="kcal">{f.kcal ?? '—'} kcal <span class="small">({f.kj} kJ) /100 g</span></span>
					</div>
					<div class="small">
						Protein {num(f.protein)} · Fat {num(f.fat)} · Carbs {num(f.carbs)} · Sugars {num(f.sugars)}
						{#if f.serving && f.servingKcal !== null}<br />{f.serving.name} ({f.serving.g} g): about {f.servingKcal} kcal{/if}
					</div>
					<div class="src">{f.group} · AFCD {f.key} · checked {list.source.afcd.readOn}</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="small">Nothing matches. Foods that aren’t in the official list (South African foods, for example) aren’t shown rather than guessed.</p>
	{/if}
	{#if pages > 1}
		<div class="pager">
			{#if list.page > 0}<a href={linkFor({ fp: String(list.page) })} data-sveltekit-noscroll>← Previous</a>{/if}
			{#if list.page + 1 < pages}<a href={linkFor({ fp: String(list.page + 2) })} data-sveltekit-noscroll>Next →</a>{/if}
		</div>
	{/if}
	<p class="small">
		Source: <a href={list.source.afcd.url} rel="noopener noreferrer" target="_blank">{list.source.afcd.name}</a>; servings from <a href={list.source.measures.url} rel="noopener noreferrer" target="_blank">{list.source.measures.name}</a>. Both checked {list.source.afcd.readOn}. {list.source.attribution}, {list.source.licence}.
		{#if list.source.kcalComputed}Calories are worked out from the kilojoules (kJ ÷ 4.184).{/if}
	</p>
</div>

<style>
	.find { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; }
	.find input[type='search'] { flex: 1 1 14rem; }
	.find select { flex: 1 1 12rem; }
	.tick { display: flex; gap: 0.3rem; align-items: center; font-size: 0.85rem; }
	.az { display: flex; flex-wrap: wrap; gap: 0.15rem; margin: 0.25rem 0 0.5rem; }
	.az a { padding: 0.2rem 0.35rem; font-size: 0.8rem; text-decoration: none; color: var(--muted); border: 1px solid transparent; border-radius: var(--radius); }
	.az a.on { color: var(--accent-text); border-color: var(--line); }
	.foods { list-style: none; padding: 0; margin: 0; }
	.foods li { padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.top { display: flex; gap: 0.5rem; justify-content: space-between; align-items: baseline; }
	.name { font-weight: 600; }
	.kcal { white-space: nowrap; font-family: var(--font-mono); }
	.src { font-size: 0.72rem; color: var(--muted); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.pager { display: flex; justify-content: space-between; margin: 0.5rem 0; }
	input, select { box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.tick input { padding: 0; }
	button { font: inherit; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; cursor: pointer; }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
</style>
