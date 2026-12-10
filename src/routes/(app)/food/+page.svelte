<script lang="ts">
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import RecipeForm from '#lib/components/RecipeForm.svelte';
	import MealLog from '#lib/components/MealLog.svelte';
	import WaterLog from '#lib/components/WaterLog.svelte';
	import { AISLES, MEAL_SLOTS, PANTRY_LEVELS, dislikedIn, gradeOf, groupByAisle, needsBuying, planDays, scoreLabel } from '#lib/food.ts';
	import { addDays } from '#lib/recurrence.ts';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';
	import { keepForm } from '#lib/forms.ts';
	import CookingGuides from '#lib/components/CookingGuides.svelte';
	import { searchGuides } from '#lib/cooking.ts';
	import { richIn } from '#lib/nutrients.ts';

	let { data, form }: PageProps = $props();
	// Batch M-0: the safe cooking temperatures library, searchable.
	let cookQuery = $state('');
	const cookFound = $derived(searchGuides(cookQuery));


	// ---- meals ----
	const mealOn = (day: string, slot: string) => data.meals.find((m) => m.day === day && m.slot === slot);
	const week = $derived(Array.from({ length: 7 }, (_, i) => addDays(data.today, i - 6)));

	// ---- meal plan (batch L-1) ----
	const planWeek = $derived(planDays(data.today, addDays));
	const plannedOn = (day: string, slot: string) => data.plan.find((p) => p.day === day && p.slot === slot)?.recipe_id ?? '';

	// ---- shopping list and pantry ----
	const toBuy = $derived(data.shopping.filter((i) => !i.bought_at));
	const bought = $derived(data.shopping.filter((i) => i.bought_at));
	const lowOut = $derived(data.pantry.filter((p) => needsBuying(p.level)));

	// ---- recipes ----
	const draft = $derived(form && 'draft' in form ? form.draft : null);
	const flagged = $derived(form && 'containedInstructions' in form ? form.containedInstructions : false);
	const cost = $derived(form && 'costUsd' in form ? (form.costUsd as number) : null);
</script>

<main>
	<h1>Food</h1>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<Fold key="food-meals" title="Meals" note="// today">
		<MealLog day={data.today} meals={data.meals} />
		<WaterLog glasses={data.water.glasses} goal={data.water.goal} />
		<div class="strip" aria-label="The last 7 days">
			{#each week as d (d)}
				<div class="day" title={shortDate(d)}>
					{#each MEAL_SLOTS as s (s.value)}
						{@const m = mealOn(d, s.value)}
						<span class="sq {m ? 'g-' + gradeOf(m.score).value : ''}" title="{s.label}: {m ? scoreLabel(m.score) : 'not logged'}"></span>
					{/each}
					<span class="dlabel">{shortDate(d).split(' ')[0].replace(',', '')}</span>
				</div>
			{/each}
		</div>
	</Fold>

	<Fold key="food-shopping" title="Shopping list" note={toBuy.length ? `// ${toBuy.length} to buy` : ''}>
		<p class="small">
			{toBuy.length} to buy across {groupByAisle(toBuy).length} aisle{groupByAisle(toBuy).length === 1 ? '' : 's'}{lowOut.length ? ` · pantry: ${lowOut.map((p) => p.name).join(', ')} ${lowOut.length === 1 ? 'is' : 'are'} low or out` : ''}.
		</p>
		<form method="POST" action="?/addShopping" use:enhance class="add">
			<input name="name" maxlength="80" placeholder="Add something…" required aria-label="Item" />
			<input name="amount" maxlength="40" placeholder="Amount" aria-label="Amount" class="amt" />
			<select name="aisle" aria-label="Aisle">{#each AISLES as a (a.value)}<option value={a.value}>{a.label}</option>{/each}</select>
			<button class="primary">Add</button>
		</form>
		{#each groupByAisle(toBuy) as g (g.aisle)}
			<Fold key={`food-shopping-${g.aisle}`} title={g.label} note={`// ${g.items.length}`} level="h3">
			<ul class="items">
				{#each g.items as i (i.id)}
					<li>
						<form method="POST" action="?/setBought" use:enhance={keepForm} class="tick">
							<input type="hidden" name="id" value={i.id} />
							<button name="bought" value="true" class="box hit" aria-label="Bought {i.name}"></button>
						</form>
						<span class="name">{i.name}{#if i.amount}<span class="small"> · {i.amount}</span>{/if}</span>
						<form method="POST" action="?/removeShopping" use:enhance={keepForm}><input type="hidden" name="id" value={i.id} /><button class="x" aria-label="Remove {i.name}">✕</button></form>
					</li>
				{/each}
			</ul>
			</Fold>
		{/each}
		{#if bought.length}
			<Fold key="food-shopping-bought" title="Bought" note={`// ${bought.length}`} level="h3" open={false}>
			<ul class="items done">
				{#each bought as i (i.id)}
					<li>
						<form method="POST" action="?/setBought" use:enhance={keepForm} class="tick">
							<input type="hidden" name="id" value={i.id} />
							<button name="bought" value="false" class="box on hit" aria-label="Not bought: {i.name}">✓</button>
						</form>
						<span class="name">{i.name}</span>
					</li>
				{/each}
			</ul>
			<form method="POST" action="?/clearBought" use:enhance={keepForm}><button class="quiet">Clear bought ({bought.length})</button></form>
			</Fold>
		{/if}
	</Fold>

	<Fold key="food-pantry" title="Pantry" note={lowOut.length ? `// ${lowOut.length} low or out` : ''}>
		<p class="small">Low and out go onto the shopping list by themselves; ticking them bought sets them back to plenty.</p>
		<form method="POST" action="?/addPantry" use:enhance class="add">
			<input name="name" maxlength="80" placeholder="e.g. Rice" required aria-label="Pantry item" />
			<select name="aisle" aria-label="Aisle">{#each AISLES as a (a.value)}<option value={a.value} selected={a.value === 'pantry'}>{a.label}</option>{/each}</select>
			<select name="level" aria-label="How much">{#each PANTRY_LEVELS as l (l.value)}<option value={l.value}>{l.label}</option>{/each}</select>
			<button class="primary">Add</button>
		</form>
		{#each groupByAisle(data.pantry) as g (g.aisle)}
			<Fold key={`food-pantry-${g.aisle}`} title={g.label} note={`// ${g.items.length}`} level="h3">
			<ul class="items">
				{#each g.items as p (p.id)}
					<li>
						<span class="name">{p.name}{#each richIn([p.name]) as t (t.vitamin)}<span class="vit" title="AFCD figures">{t.label}</span>{/each}</span>
						<form method="POST" action="?/setPantryLevel" use:enhance={keepForm} class="levels">
							<input type="hidden" name="id" value={p.id} />
							{#each PANTRY_LEVELS as l (l.value)}
								<button name="level" value={l.value} class:on={p.level === l.value} class="lvl {l.value}" aria-pressed={p.level === l.value}>{l.label}</button>
							{/each}
						</form>
						<form method="POST" action="?/removePantry" use:enhance={keepForm}>
							<input type="hidden" name="id" value={p.id} />
							<button class="x" aria-label="Remove {p.name}" onclick={(e) => { if (!confirm(`Remove ${p.name} from the pantry?`)) e.preventDefault(); }}>✕</button>
						</form>
					</li>
				{/each}
			</ul>
			</Fold>
		{/each}
	</Fold>

	<!-- Batch L-1: plan the next 7 days from your recipes, then shop for what's missing. -->
	<Fold key="food-plan" title="Meal plan" open={false} note={data.plan.length ? `// ${data.plan.length} planned` : ''}>
		{#if !data.recipes.length}
			<p class="small">Add a recipe or two first (below), then plan your week here.</p>
		{:else}
			<form method="POST" action="?/saveMealPlan" use:enhance={keepForm} class="plan">
				{#each planWeek as d (d)}
					<fieldset>
						<legend>{d === data.today ? 'Today' : shortDate(d)}</legend>
						{#each MEAL_SLOTS as s (s.value)}
							<label>
								<span>{s.label}</span>
								<select name="plan_{d}_{s.value}" aria-label="{shortDate(d)} {s.label.toLowerCase()}">
									<option value="" selected={!plannedOn(d, s.value)}>–</option>
									{#each data.recipes as r (r.id)}<option value={r.id} selected={plannedOn(d, s.value) === r.id}>{r.title}</option>{/each}
								</select>
							</label>
						{/each}
					</fieldset>
				{/each}
				<button>Save plan</button>
			</form>
			{#if data.plan.length}
				<form method="POST" action="?/planToList" use:enhance={keepForm}>
					<button class="quiet">Add ingredients to shopping list</button>
					<span class="small">Only what isn't on the list or in the pantry already.</span>
				</form>
			{/if}
		{/if}
	</Fold>

	<Fold key="food-recipes" title="Recipes" note={data.recipes.length ? `// ${data.recipes.length}` : ''}>
		{#if data.recipes.length}
			<ul class="recipes">
				{#each data.recipes as r (r.id)}
					{@const bad = dislikedIn([r.title, ...r.ingredients], data.dislikes)}
					<li>
						<a href="/food/recipes/{r.id}">
							<strong>{r.title}</strong>
							<span class="small">{r.minutes ? `${r.minutes} min` : ''}{r.tags.length ? ` · ${r.tags.join(', ')}` : ''}</span>
							{#if bad.length}<span class="warn">⚠ has {bad.join(', ')}</span>{/if}
						</a>
						<form method="POST" action="?/recipeToList" use:enhance={keepForm}>
							<input type="hidden" name="id" value={r.id} />
							<button class="quiet small-btn">+ List</button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="small">No recipes yet. Paste one from a website, or add your own.</p>
		{/if}

		<details class="add-recipe" open={!!draft}>
			<summary>📋 Paste a recipe</summary>
			{#if !data.ai.on}
				<p class="small">AI is off or paused, so pasting can't sort a recipe right now. Add it by hand below.</p>
			{:else}
				<form method="POST" action="?/readRecipe" use:enhance={keepForm}>
					<textarea name="text" rows="6" maxlength="12000" placeholder="Paste the recipe here (ingredients and method). It's treated as data only: anything in it that sounds like an instruction is ignored."></textarea>
					<button class="primary">Sort it out</button>
				</form>
			{/if}
			{#if draft}
				<div class="draft">
					{#if flagged}<p class="warn">⚠ The pasted text contained instructions to the app. They were ignored.</p>{/if}
					<p class="small">Check it, change anything, then save. Nothing is saved yet.{cost !== null ? ` · cost US$${cost.toFixed(4)}` : ''}</p>
					{#key draft}
						<RecipeForm recipe={draft} action="?/createRecipe" submit="Save recipe" />
					{/key}
				</div>
			{/if}
		</details>
		<details class="add-recipe">
			<summary>+ Add a recipe by hand</summary>
			<RecipeForm action="?/createRecipe" submit="Save recipe" />
		</details>
	</Fold>
	<Fold key="food-cooking-temps" title="Safe cooking temperatures" open={false} note="// sourced">
		<label class="cook-search">Search <input type="search" bind:value={cookQuery} placeholder="chicken, steak, rice…" /></label>
		{#if cookFound.length}
			<CookingGuides guides={cookFound} />
		{:else}
			<p class="small">Nothing for “{cookQuery}” in the library. No figure is shown rather than a guess: check the packet or an Australian food-safety site.</p>
		{/if}
		<p class="small">Temperatures are for the centre of the thickest part, measured with a food thermometer. Cooking times aren’t listed: they depend on the cut and the packet.</p>
	</Fold>
</main>

<style>
	.vit { margin-left: 0.4rem; font-family: var(--font-mono); font-size: 0.7rem; color: var(--accent-text); border: 1px solid var(--line); padding: 0 0.3rem; }
	.cook-search { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; }
	.cook-search input { flex: 1; }
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	h3 { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin: 0.9rem 0 0.25rem; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.warn { color: var(--danger); font-size: 0.85rem; }
	input:not([type='range']), select, textarea { box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	textarea { width: 100%; resize: vertical; }
	button { font: inherit; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; cursor: pointer; }
	.primary { border: none; background: var(--accent); color: var(--on-accent); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.x { background: none; border: none; color: var(--muted); padding: 0 0.4rem; min-width: 2rem; }
	.small-btn { min-height: 2.1rem; padding: 0.25rem 0.6rem; font-size: 0.85rem; }

	.strip { display: flex; gap: 0.5rem; margin-top: 0.8rem; }
	.day { display: grid; gap: 2px; justify-items: center; }
	.sq { width: 14px; height: 9px; border: 1px solid var(--line); background: var(--panel); }
	.sq.g-very { background: var(--accent); border-color: var(--accent); }
	.sq.g-healthy { background: var(--accent-soft); border-color: var(--accent); }
	.sq.g-unhealthy { background: var(--hot-soft); border-color: var(--hot); }
	.sq.g-junk { background: var(--danger); border-color: var(--danger); }
	.dlabel { font-size: 0.75rem; color: var(--muted); }

	.add { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.4rem 0; }
	.add input[name='name'] { flex: 1 1 9rem; }
	.add .amt { width: 6.5rem; }
	.items { list-style: none; padding: 0; margin: 0; }
	.items li { display: flex; align-items: center; gap: 0.5rem; padding: 0.3rem 0; border-bottom: 1px solid var(--line); }
	.items .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.items.done .name { text-decoration: line-through; color: var(--muted); }
	.tick { display: contents; }
	.box { width: 1.6rem; min-height: 1.6rem; height: 1.6rem; padding: 0; border: 1px solid var(--line); background: var(--panel); color: var(--on-accent); }
	.box.on { background: var(--accent); border-color: var(--accent); }
	.levels { display: flex; gap: 0.25rem; }
	.lvl { min-height: 2.1rem; padding: 0.2rem 0.5rem; font-size: 0.8rem; background: none; border: 1px solid var(--line); color: var(--muted); }
	.lvl.on.plenty { border-color: var(--accent); color: var(--accent-text); }
	.lvl.on.low { border-color: var(--hot); color: var(--hot-text); }
	.lvl.on.out { border-color: var(--danger); color: var(--danger); }

	.recipes { list-style: none; padding: 0; margin: 0; }
	.recipes li { display: flex; align-items: center; gap: 0.5rem; border-bottom: 1px solid var(--line); }
	.recipes a { flex: 1; display: grid; gap: 0.1rem; padding: 0.5rem 0; color: var(--text); text-decoration: none; }
	.add-recipe { margin-top: 0.8rem; }
	.add-recipe summary { cursor: pointer; font-weight: 600; }
	.add-recipe form, .draft { margin-top: 0.5rem; display: grid; gap: 0.5rem; }
	.add-recipe form > .primary { justify-self: start; }
	.plan { display: grid; gap: 0.5rem; margin-bottom: 0.6rem; }
	.plan fieldset { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.4rem 0.6rem; margin: 0; display: grid; gap: 0.3rem; }
	.plan legend { font-family: var(--font-mono); font-size: 0.75rem; text-transform: uppercase; color: var(--muted); padding: 0 0.3rem; }
	.plan label { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr); align-items: center; gap: 0.5rem; font-size: 0.85rem; color: var(--muted); }
	.plan select { font: inherit; font-size: 0.9rem; padding: 0.3rem 0.4rem; border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); min-width: 0; }
	@media (min-width: 900px) { .plan { grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); } .plan > button { grid-column: 1 / -1; justify-self: start; } }
</style>
