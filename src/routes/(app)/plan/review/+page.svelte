<script lang="ts">
	import { formatMoney } from '#lib/money.ts';
	import MealLog from '#lib/components/MealLog.svelte';
	import WaterLog from '#lib/components/WaterLog.svelte';
	import { foodSummary } from '#lib/food.ts';
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { saveForm } from '#lib/forms.ts';
	import { fade } from 'svelte/transition';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import { rankLabel } from '#lib/ranking.ts';
	import SortChips from '#lib/components/SortChips.svelte';
	import HabitGrid from '#lib/components/HabitGrid.svelte';
	import TaskEdit from '#lib/components/TaskEdit.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const foodLine = $derived(foodSummary(data.meals.map((m) => m.score), data.water.glasses, data.water.goal));
	// Which leftover has its full edit box open (it includes "Make this a habit").
	let editing = $state<string | null>(null);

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
	<p class="crumbs"><a href="/plan">Tasks</a> · <a href="/week">Week board</a> · <a href="/review">Weekly review</a></p>
	<h1>Nightly review</h1>
	<ol class="steps">
		<li class:now={!data.checkin}>Check in</li>
		<li class:now={!!data.checkin && !!current}>Sort new items</li>
		<li class:now={!!data.checkin && !current}>Leftovers</li>
		<li>Plan tomorrow</li>
		<li>Load check</li>
		<li>Confirm</li>
	</ol>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />
	<p class="lit-today"><span class="mark on" aria-hidden="true"></span> {data.litToday} lit today{data.litToday ? '. Nice.' : ' so far.'}</p>
	{#if data.billsTomorrow.length}
		<p class="bills"><a href="/money/plan?tab=bills">Bills due tomorrow:</a> {data.billsTomorrow.map((b) => `${b.name} ${formatMoney(b.cents)}`).join(', ')}</p>
	{/if}

	<div class="cols">
	<div class="col">
	<Fold key="nightly-checkin" title="Check in" keep>
		<form method="POST" action="?/checkin" use:enhance={saveForm} class="checkin">
			{#each [['mood', 'Mood'], ['energy', 'Energy'], ['sleep_quality', 'Sleep quality']] as [field, text] (field)}
				<div class="scale" role="group" aria-label={text}>
					<span class="lab">{text}</span>
					{#each [1, 2, 3, 4, 5] as n (n)}
						<label><input type="radio" name={field} value={n} checked={(data.checkin as Record<string, unknown> | null)?.[field] === n} /><span>{n}</span></label>
					{/each}
				</div>
			{/each}
			<label class="hours">Sleep last night (hours) <input type="number" name="sleep_hours" step="0.5" min="0" max="24" value={data.checkin?.sleep_hours ?? ''} /></label>
			<div><button>{data.checkin ? 'Update check-in' : 'Save check-in'}</button></div>
		</form>
	</Fold>

	{#if data.habits.length}
		<Fold key="nightly-habits" title="Habits">
			<p class="small">Tap a box to tick it done; tap again to untick. Skip means not tonight, and it won’t count against you.</p>
			<HabitGrid routines={data.habits} />
		</Fold>
	{/if}

	</div>
	<div class="col">
	<Fold key="nightly-food" title="Food today" keep>
		<!-- Batch L-1: the food side of the day in one line (meals by grade, and water). -->
		<p class="small food-line">{foodLine}</p>
		<MealLog day={data.today} meals={data.meals} />
		<WaterLog glasses={data.water.glasses} goal={data.water.goal} />
	</Fold>

	<Fold key="nightly-sort" title="Sort new items" keep>
		{#if current}
			<p class="small">{toSort.length} to go. Pick a category and a rank (the AI’s guess is already picked when it had one). A due date is optional.</p>
			{#key current.id}
				<form method="POST" action="?/update" use:enhance={leave(current.id)} class="sort-card" in:fade={{ duration: 150 }}>
					<input type="hidden" name="id" value={current.id} />
					<div class="title">{current.title}</div>
					{#if current.ai_suggestion?.question}<div class="q">? {current.ai_suggestion.question}</div>{/if}
					<SortChips key={current.id} categories={data.categories} used={data.used} suggestion={current.ai_suggestion} />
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
	</Fold>

	<Fold key="nightly-leftovers" title="Today’s leftovers" keep>
		{#if left.length === 0}
			<p>Nothing left over from today. 🎉</p>
		{:else}
			<p class="small">For each one: bump it up, reduce it, delete it, or move it to tomorrow, this week or the backlog. Anything you leave goes back to the Dump.</p>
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
							<!-- Batch O-3: or keep it on this week's board, or send it back to the backlog. -->
							<form method="POST" action="?/weekNotToday" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} />
								<button class="plain">This week</button>
							</form>
							<form method="POST" action="?/weekDrop" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} />
								<button class="plain">Backlog</button>
							</form>
							<form method="POST" action="?/remove" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} />
								<button class="plain danger">Delete</button>
							</form>
							<button type="button" class="plain" aria-expanded={editing === t.id} onclick={() => (editing = editing === t.id ? null : t.id)}>✏ Edit</button>
						</div>
						{#if editing === t.id}
							<TaskEdit task={t} categories={data.categories} goals={data.goals} submit={quiet} onclose={() => (editing = null)} narrow />
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</Fold>
	</div>
	</div>

	<a class="next" href="/plan?day=tomorrow">Next: plan tomorrow →</a>
	<p class="small">On the next screen, bump things across from the Dump, crown the frog, watch the load check, then press Confirm tomorrow.</p>
</main>

<style>
	.lit-today { display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0 0.75rem; font-size: 0.9rem; }
	.lit-today .mark { pointer-events: none; }
	.crumbs { font-size: 0.85rem; }
	main { max-width: 72rem; margin: 0 auto; padding: 0 1.5rem; }
	.cols { display: grid; gap: 0 2.5rem; }
	.col { min-width: 0; }
	@media (min-width: 900px) { .cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); align-items: start; } }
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
	.checkin { display: grid; gap: 0.4rem; }
	.scale { display: flex; align-items: center; gap: 0.3rem; }
	.scale .lab { width: 6.5rem; font-size: 0.85rem; }
	.scale input { position: absolute; opacity: 0; width: 0; height: 0; }
	.scale label span { display: grid; place-items: center; width: 1.9rem; height: 1.6rem; border: 1px solid var(--line); font-family: var(--font-mono); font-size: 0.75rem; cursor: pointer; }
	.scale input:checked + span { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.scale input:focus-visible + span { outline: 2px solid var(--accent); }
	.hours { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--muted); max-width: 12rem; }
	.hours input { font: inherit; padding: 0.3rem 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); }
	.sort-card { display: grid; gap: 0.4rem; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem; }
	.q { font-size: 0.85rem; font-style: italic; color: var(--text); }
	.date { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--muted); max-width: 12rem; }
	.date input { font: inherit; padding: 0.3rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); }
	.next { display: block; margin-top: 1.5rem; text-align: center; padding: 0.7rem; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); text-decoration: none; font-weight: 600; }
	.bills { font-family: var(--font-mono); font-size: 0.8rem; color: var(--hot-text); margin: 0 0 0.75rem; }
	.bills a { color: inherit; }
</style>
