<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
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
	import { keepForm, addForm } from '#lib/forms.ts';
	import CookingGuide from '#lib/components/CookingGuide.svelte';
	import FoodList from '#lib/components/FoodList.svelte';
	import { richIn } from '#lib/nutrients.ts';

	let { data, form }: PageProps = $props();
	// Batch M-0: the safe cooking temperatures library, searchable.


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

<!-- Batch Z-3: today's food, what to buy, and what's in the house, side by side on a PC. -->
<main class="page">
	<PageHead title="Food" sub={shortDate(data.today)}>
		{#snippet actions()}
			<a class="ui-btn" href="/food?fold=food-recipes">Recipes</a>
			<a class="ui-btn" href="/food?fold=food-cooking-guide">Cooking guide</a>
			<a class="ui-btn" href="/food?fold=food-list">Food list</a>
		{/snippet}
	</PageHead>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<div class="areas three">
	<div>
	<Fold key="food-meals" title="Meals" note="// today">
		<MealLog day={data.today} meals={data.meals} />
		<WaterLog glasses={data.water.glasses} goal={data.water.goal} />
		<!-- The last seven days, a square for each meal. The words are in each square's label. -->
		<p class="ui-label week-label">Last 7 days</p>
		<div class="strip">
			<div class="day slots" aria-hidden="true">
				<span class="dlabel">&nbsp;</span>
				{#each MEAL_SLOTS as s (s.value)}<span class="sname">{s.label}</span>{/each}
			</div>
			{#each week as d (d)}
				<div class="day" title={shortDate(d)}>
					<span class="dlabel">{shortDate(d).split(' ')[0].replace(',', '')}</span>
					{#each MEAL_SLOTS as s (s.value)}
						{@const m = mealOn(d, s.value)}
						{@const words = `${shortDate(d)}, ${s.label.toLowerCase()}: ${m ? scoreLabel(m.score).toLowerCase() : 'not logged'}`}
						<span class="sq {m ? 'g-' + gradeOf(m.score).value : ''}" role="img" title={words} aria-label={words}></span>
					{/each}
				</div>
			{/each}
		</div>
	</Fold>

	<!-- Batch L-1: plan the next 7 days from your recipes, then shop for what's missing. -->
	<Fold key="food-plan" title="Meal plan" open={false} note={data.plan.length ? `// ${data.plan.length} planned` : ''}>
		{#if !data.recipes.length}
			<p class="small">Add a recipe or two first (in Recipes), then plan your week here.</p>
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
	</div>

	<div>
	<!-- Batch P-1: Today's "Weekly shop" line lands here. -->
	<span id="shopping"></span>
	<Fold key="food-shopping" title="Shopping list" note={toBuy.length ? `// ${toBuy.length} to buy` : ''}>
		<p class="small">
			{toBuy.length} to buy across {groupByAisle(toBuy).length} aisle{groupByAisle(toBuy).length === 1 ? '' : 's'}{lowOut.length ? ` · pantry: ${lowOut.map((p) => p.name).join(', ')} ${lowOut.length === 1 ? 'is' : 'are'} low or out` : ''}.
		</p>
		<form method="POST" action="?/addShopping" use:enhance={addForm} class="add">
			<input name="name" maxlength="80" placeholder="Add something…" required aria-label="Item" />
			<input name="amount" maxlength="40" placeholder="Amount" aria-label="Amount" class="amt" />
			<select name="aisle" aria-label="Aisle">{#each AISLES as a (a.value)}<option value={a.value}>{a.label}</option>{/each}</select>
			<button class="lead">Add</button>
		</form>
		{#each groupByAisle(toBuy) as g (g.aisle)}
			<Fold key={`food-shopping-${g.aisle}`} title={g.label} note={`// ${g.items.length}`} level="h3">
			<ul class="items">
				{#each g.items as i (i.id)}
					<li data-hit={i.id}>
						<form method="POST" action="?/setBought" use:enhance={keepForm} class="tick">
							<input type="hidden" name="id" value={i.id} />
							<button name="bought" value="true" class="box hit" aria-label="Bought {i.name}"></button>
						</form>
						<span class="name">{i.name}</span>
						{#if i.amount}<span class="amount">{i.amount}</span>{/if}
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

	</div>

	<div>
	<Fold key="food-pantry" title="Pantry" note={lowOut.length ? `// ${lowOut.length} low or out` : ''}>
		<p class="small">Low and out go onto the shopping list by themselves; ticking them bought sets them back to plenty.</p>
		<form method="POST" action="?/addPantry" use:enhance={addForm} class="add">
			<input name="name" maxlength="80" placeholder="e.g. Rice" required aria-label="Pantry item" />
			<select name="aisle" aria-label="Aisle">{#each AISLES as a (a.value)}<option value={a.value} selected={a.value === 'pantry'}>{a.label}</option>{/each}</select>
			<select name="level" aria-label="How much">{#each PANTRY_LEVELS as l (l.value)}<option value={l.value}>{l.label}</option>{/each}</select>
			<button class="lead">Add</button>
		</form>
		{#each groupByAisle(data.pantry) as g (g.aisle)}
			<Fold key={`food-pantry-${g.aisle}`} title={g.label} note={`// ${g.items.length}`} level="h3">
			<ul class="items">
				{#each g.items as p (p.id)}
					<li data-hit={p.id}>
						<span class="name">{p.name}{#each richIn([p.name]) as t (t.vitamin)}<span class="vit" title="AFCD figures">{t.label}</span>{/each}</span>
						<form method="POST" action="?/setPantryLevel" use:enhance={keepForm} class="levels">
							<input type="hidden" name="id" value={p.id} />
							{#each PANTRY_LEVELS as l (l.value)}
								<button name="level" value={l.value} class:on={p.level === l.value} class="lvl {l.value}" aria-pressed={p.level === l.value}>{#if p.level === l.value && l.value !== 'plenty'}<span class="warnmark" aria-hidden="true">⚠</span>{/if}{l.label}</button>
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
					<button class="lead">Sort it out</button>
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
	</div>
	</div>
	<Fold key="food-cooking-guide" title="Cooking guide" open={false} note="// estimates, sourced">
		<CookingGuide />
	</Fold>
	<Fold key="food-list" title="Food list" open={false} note={`// ${data.foodList.total} foods, calories per 100 g`}>
		<FoodList list={data.foodList} />
	</Fold>
</main>

<style>
	.vit { margin-left: 0.4rem; font-family: var(--font-mono); font-size: var(--t-label); color: var(--accent-text); border: 1px solid var(--line); padding: 0 0.3rem; white-space: nowrap; }
	.small { font-size: var(--t-body); color: var(--muted); }
	.warn { color: var(--danger); font-size: var(--t-body); }
	input:not([type='range']), select, textarea { box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	textarea { width: 100%; resize: vertical; }
	.x { min-height: var(--ctl-sm); min-width: 2rem; padding: 0 0.4rem; border: none; background: none; color: var(--muted); }
	.small-btn { min-height: var(--ctl-sm); padding: 0 0.6rem; }

	.week-label { margin: 0.6rem 0 0.2rem; }
	.strip { display: grid; grid-template-columns: 5rem repeat(7, minmax(0, 1fr)); gap: 0.3rem; }
	.day { display: grid; grid-template-rows: auto repeat(3, 0.9rem); gap: 3px; justify-items: center; }
	.day.slots { justify-items: start; }
	.sname { font-size: var(--t-small); line-height: 0.9rem; color: var(--muted); }
	.sq { width: 100%; height: 100%; box-sizing: border-box; border: 1px solid var(--line); background: var(--panel); }
	.sq.g-very { background: var(--accent); border-color: var(--accent); }
	.sq.g-healthy { background: var(--accent-soft); border-color: var(--accent); }
	.sq.g-unhealthy { background: var(--hot-soft); border-color: var(--hot); }
	.sq.g-junk { background: var(--danger); border-color: var(--danger); }
	.dlabel { font-size: var(--t-small); color: var(--muted); }

	.add { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.4rem 0; }
	.add input[name='name'] { flex: 1 1 9rem; }
	.add .amt { width: 6.5rem; }
	.items { list-style: none; padding: 0; margin: 0; }
	.items li { display: flex; align-items: center; gap: 0.5rem; padding: 0.15rem 0; border-bottom: 1px solid var(--line); }
	.items li:last-child { border-bottom: 0; }
	.items .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.amount { font-family: var(--font-fig); font-size: var(--t-small); color: var(--muted); }
	/* Batch Z-3: an aisle's name is a small label, so the list itself is what you read. */
	main :global(.fold.sub .head .name) { font-family: var(--font-mono); font-size: var(--t-label); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
	/* The shortcuts in the title row are for a PC; on a phone those sections are just below. */
	@media (max-width: 899px) { main :global(.phd .acts) { display: none; } }
	.items.done .name { text-decoration: line-through; color: var(--muted); }
	.tick { display: contents; }
	.box { width: 1.6rem; min-height: 1.6rem; height: 1.6rem; padding: 0; border: 1px solid var(--line); background: var(--panel); color: var(--on-accent); }
	.box.on { background: var(--accent); border-color: var(--accent); }
	.levels { display: flex; gap: 0.25rem; }
	.lvl { min-height: var(--ctl-sm); padding: 0 0.5rem; font-weight: 600; font-size: var(--t-small); background: none; border: 1px solid var(--line); color: var(--muted); }
	.warnmark { margin-right: 0.25rem; }
	.lvl.on.plenty { border-color: var(--accent); color: var(--accent-text); }
	.lvl.on.low { border-color: var(--hot); color: var(--hot-text); }
	.lvl.on.out { border-color: var(--danger); color: var(--danger); }

	.recipes { list-style: none; padding: 0; margin: 0; }
	.recipes li { display: flex; align-items: center; gap: 0.5rem; border-bottom: 1px solid var(--line); }
	.recipes a { flex: 1; display: grid; gap: 0.1rem; padding: 0.5rem 0; color: var(--text); text-decoration: none; }
	.add-recipe { margin-top: 0.8rem; }
	.add-recipe summary { cursor: pointer; font-weight: 600; }
	.add-recipe form, .draft { margin-top: 0.5rem; display: grid; gap: 0.5rem; }
	.add-recipe form > .lead { justify-self: start; }
	.plan { display: grid; gap: 0.5rem; margin-bottom: 0.6rem; }
	.plan fieldset { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.4rem 0.6rem; margin: 0; display: grid; gap: 0.3rem; }
	.plan legend { font-family: var(--font-mono); font-size: var(--t-small); text-transform: uppercase; color: var(--muted); padding: 0 0.3rem; }
	.plan label { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr); align-items: center; gap: 0.5rem; font-size: var(--t-body); color: var(--muted); }
	.plan select { min-width: 0; }
	@media (min-width: 600px) { .plan { grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr)); } .plan > button { grid-column: 1 / -1; justify-self: start; } }
</style>
