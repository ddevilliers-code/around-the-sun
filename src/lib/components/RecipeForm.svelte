<script lang="ts">
	// One recipe form (batch H-0), used for a new recipe, a pasted draft and editing.
	// Ingredients are rows (name, amount, aisle). Nutrition is optional and folded away;
	// if you fill it in, it needs a source and a date (the server and database check).
	import { enhance } from '$app/forms';
	import { AISLES } from '#lib/food.ts';

	interface Draft {
		title?: string;
		serves?: number | null;
		minutes?: number | null;
		steps?: string;
		tags?: string[];
		source?: string;
		ingredients?: { name: string; amount: string; aisle: string }[];
		serving_g?: number | null;
		kcal?: number | null;
		protein_g?: number | null;
		carbs_g?: number | null;
		fat_g?: number | null;
		nutrition_source?: string | null;
		nutrition_date?: string | null;
		nutrition_estimate?: boolean;
	}
	interface Props {
		recipe?: Draft;
		action: string;
		submit: string;
		/** Keep the form as typed after saving (editing) or let the page move on (new). */
		keep?: boolean;
	}
	let { recipe = {}, action, submit, keep = false }: Props = $props();

	const blankRow = () => ({ name: '', amount: '', aisle: 'other' });
	// svelte-ignore state_referenced_locally
	let rows = $state(recipe.ingredients?.length ? recipe.ingredients.map((g) => ({ ...g })) : [blankRow()]);
	const v = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
	// svelte-ignore state_referenced_locally
	const hasNutrition = [recipe.serving_g, recipe.kcal, recipe.protein_g, recipe.carbs_g, recipe.fat_g].some((n) => n !== null && n !== undefined);
</script>

<form method="POST" {action} use:enhance={() => async ({ update }) => update({ reset: !keep })} class="recipe">
	<label class="wide"><span class="label">Title</span><input name="title" value={recipe.title ?? ''} maxlength="120" required /></label>
	<div class="three">
		<label><span class="label">Serves</span><input name="serves" value={v(recipe.serves)} inputmode="numeric" /></label>
		<label><span class="label">Minutes</span><input name="minutes" value={v(recipe.minutes)} inputmode="numeric" /></label>
		<label><span class="label">Tags (commas)</span><input name="tags" value={(recipe.tags ?? []).join(', ')} maxlength="400" placeholder="air fryer, quick" /></label>
	</div>

	<fieldset>
		<legend class="label">Ingredients</legend>
		{#each rows as r, i (i)}
			<div class="ing">
				<input name="ing_name" bind:value={r.name} maxlength="80" placeholder="e.g. chicken thighs" aria-label="Ingredient {i + 1}" />
				<input name="ing_amount" bind:value={r.amount} maxlength="40" placeholder="500 g" aria-label="Ingredient {i + 1} amount" />
				<select name="ing_aisle" bind:value={r.aisle} aria-label="Ingredient {i + 1} aisle">
					{#each AISLES as a (a.value)}<option value={a.value}>{a.label}</option>{/each}
				</select>
				<button type="button" class="x" aria-label="Remove ingredient {i + 1}" onclick={() => { rows.splice(i, 1); if (!rows.length) rows.push(blankRow()); }}>✕</button>
			</div>
		{/each}
		<button type="button" class="quiet" onclick={() => rows.push(blankRow())}>+ Ingredient</button>
	</fieldset>

	<label class="wide"><span class="label">Method (one step per line)</span><textarea name="steps" rows="6" maxlength="6000">{recipe.steps ?? ''}</textarea></label>
	<label class="wide"><span class="label">Where it's from (optional)</span><input name="source" value={recipe.source ?? ''} maxlength="300" placeholder="A website, a book, Mum…" /></label>

	<details class="nutrition" open={hasNutrition}>
		<summary>Nutrition (optional, per serving)</summary>
		<p class="small">For reference only. If you fill any of it in, add where the figures came from and the date. Tick "estimate" if it's a guess.</p>
		<div class="five">
			<label><span class="label">Serving (g)</span><input name="serving_g" value={v(recipe.serving_g)} inputmode="numeric" /></label>
			<label><span class="label">kcal</span><input name="kcal" value={v(recipe.kcal)} inputmode="numeric" /></label>
			<label><span class="label">Protein (g)</span><input name="protein_g" value={v(recipe.protein_g)} inputmode="decimal" /></label>
			<label><span class="label">Carbs (g)</span><input name="carbs_g" value={v(recipe.carbs_g)} inputmode="decimal" /></label>
			<label><span class="label">Fat (g)</span><input name="fat_g" value={v(recipe.fat_g)} inputmode="decimal" /></label>
		</div>
		<div class="three">
			<label class="span2"><span class="label">Source of the figures</span><input name="nutrition_source" value={recipe.nutrition_source ?? ''} maxlength="300" /></label>
			<label><span class="label">Date</span><input name="nutrition_date" type="date" value={recipe.nutrition_date ?? ''} /></label>
		</div>
		<label class="check"><input type="checkbox" name="nutrition_estimate" checked={recipe.nutrition_estimate ?? false} /> These figures are an estimate</label>
	</details>

	<button class="primary">{submit}</button>
</form>

<style>
	.recipe { display: grid; gap: 0.6rem; }
	.label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 0.2rem; }
	input:not([type='checkbox']), select, textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	textarea { resize: vertical; }
	.three { display: grid; grid-template-columns: 1fr 1fr 2fr; gap: 0.5rem; }
	.five { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.4rem; }
	.span2 { grid-column: span 2; }
	@media (max-width: 560px) { .three, .five { grid-template-columns: 1fr 1fr; } .span2 { grid-column: 1 / -1; } }
	fieldset { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.5rem; margin: 0; }
	.ing { display: grid; grid-template-columns: 1fr 6rem 8.5rem 2.25rem; gap: 0.35rem; margin-bottom: 0.35rem; }
	@media (max-width: 560px) { .ing { grid-template-columns: 1fr 5.5rem 2.25rem; } .ing select { grid-column: 1 / 3; } }
	button { font: inherit; border-radius: var(--radius); padding: 0.5rem 0.9rem; min-height: 2.5rem; cursor: pointer; }
	.primary { border: none; background: var(--accent); color: var(--on-accent); justify-self: start; }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.x { background: none; border: none; color: var(--muted); padding: 0; }
	.nutrition summary { cursor: pointer; color: var(--muted); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.check { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.4rem; }
</style>
