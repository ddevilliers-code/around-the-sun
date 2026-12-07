<script lang="ts">
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import RecipeForm from '#lib/components/RecipeForm.svelte';
	import { aisleLabel, dislikedIn } from '#lib/food.ts';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';
	import { keepForm } from '#lib/forms.ts';
	import CookingGuides from '#lib/components/CookingGuides.svelte';
	import { guidesFor } from '#lib/cooking.ts';
	import { AFCD, amountText, richIn } from '#lib/nutrients.ts';

	let { data, form }: PageProps = $props();
	const r = $derived(data.recipe);
	const bad = $derived(r ? dislikedIn([r.title, ...r.ingredients.map((i) => i.name)], data.dislikes) : []);
	const steps = $derived((r?.steps ?? '').split('\n').map((s) => s.trim()).filter(Boolean));
	// Batch M-0: safe cooking temperatures for what's in it (sourced).
	const guides = $derived(r ? guidesFor([r.title, ...r.ingredients.map((i) => i.name), r.steps ?? '']) : []);
	const rich = $derived(r ? richIn([r.title, ...r.ingredients.map((i) => i.name)]) : []);
	const hasNutrition = $derived(!!r && [r.serving_g, r.kcal, r.protein_g, r.carbs_g, r.fat_g].some((n) => n !== null));
</script>

<main>
	<p class="back"><a href="/food">‹ Food</a></p>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	{#if r}
		<h1>{r.title}</h1>
		<p class="small">
			{[r.serves ? `Serves ${r.serves}` : '', r.minutes ? `${r.minutes} min` : '', r.tags.join(', '), r.source ? `From: ${r.source}` : ''].filter(Boolean).join(' · ')}
		</p>
		{#if rich.length}
			<p class="rich">
				{#each rich as t (t.vitamin)}<span class="tag" title={t.foods.map((f) => `${f.afcdName}: ${amountText(f, t.vitamin)} (${f.key})`).join(' · ')}>{t.label}</span>{/each}
				<span class="small">from {rich.flatMap((t) => t.foods.map((f) => f.words[0])).filter((w, i, a) => a.indexOf(w) === i).join(', ')} · <a href={AFCD.url} target="_blank" rel="noopener noreferrer">AFCD</a>, checked {AFCD.readOn}</span>
			</p>
		{/if}
		{#if bad.length}<p class="warn">⚠ Has {bad.join(', ')} (on your dislikes list)</p>{/if}

		<form method="POST" action="?/toList" use:enhance={keepForm}>
			<button class="primary">Add the ingredients to the shopping list</button>
		</form>

		{#if r.ingredients.length}
			<h2>Ingredients</h2>
			<ul class="ings">
				{#each r.ingredients as g (g.id)}
					<li><span>{g.name}</span><span class="small">{g.amount}{g.amount ? ' · ' : ''}{aisleLabel(g.aisle)}</span></li>
				{/each}
			</ul>
		{/if}
		{#if steps.length}
			<h2>Method</h2>
			<ol class="steps">{#each steps as s, i (i)}<li>{s.replace(/^\d+[.)]\s*/, '')}</li>{/each}</ol>
		{/if}
		{#if guides.length}
			<h2>Safe cooking temperatures</h2>
			<CookingGuides {guides} />
			<p class="small">Check the thickest part with a food thermometer, away from any bone.</p>
		{/if}
		{#if hasNutrition}
			<h2>Nutrition per serving <span class="small">(for reference{r.nutrition_estimate ? ', an estimate' : ''})</span></h2>
			<p>
				{[r.serving_g ? `${r.serving_g} g` : '', r.kcal !== null ? `${r.kcal} kcal` : '', r.protein_g !== null ? `protein ${r.protein_g} g` : '', r.carbs_g !== null ? `carbs ${r.carbs_g} g` : '', r.fat_g !== null ? `fat ${r.fat_g} g` : ''].filter(Boolean).join(' · ')}
			</p>
			<p class="small">Source: {r.nutrition_source}{r.nutrition_date ? ` · ${shortDate(r.nutrition_date)}` : ''}</p>
		{/if}

		<details class="edit">
			<summary>Change this recipe</summary>
			{#key r}
				<RecipeForm recipe={r} action="?/save" submit="Save changes" keep />
			{/key}
			<form method="POST" action="?/delete" class="del">
				<button class="quiet danger" onclick={(e) => { if (!confirm(`Delete ${r.title}? This cannot be undone.`)) e.preventDefault(); }}>Delete recipe</button>
			</form>
		</details>
	{/if}
</main>

<style>
	.rich { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
	.tag { font-family: var(--font-mono); font-size: 0.75rem; border: 1px solid var(--accent); color: var(--accent-text); padding: 0.1rem 0.4rem; }
	.small a { color: inherit; }
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	.back a { color: var(--muted); text-decoration: none; font-size: 0.9rem; }
	h2 { font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); margin: 1.2rem 0 0.4rem; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.warn { color: var(--danger); }
	button { font: inherit; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; cursor: pointer; }
	.primary { border: none; background: var(--accent); color: var(--on-accent); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.danger { color: var(--danger); }
	.ings { list-style: none; padding: 0; margin: 0; }
	.ings li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.35rem 0; border-bottom: 1px solid var(--line); }
	.steps { padding-left: 1.3rem; }
	.steps li { margin-bottom: 0.4rem; }
	.edit { margin-top: 1.5rem; }
	.edit summary { cursor: pointer; font-weight: 600; margin-bottom: 0.6rem; }
	.del { margin-top: 1rem; }
</style>
