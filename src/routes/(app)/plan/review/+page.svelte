<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch Z-2 (24 Dec 2026): the review is one step at a time. The step you are on is open and
	// the others are folded; Next folds it and opens the one after. Every step still folds and
	// can be opened directly (tap its heading, or its line in the list beside it on a PC). The
	// review ends with one next step: plan tomorrow, or "Tomorrow is set" once it is confirmed.
	import { untrack } from 'svelte';
	import NextStep from '#lib/components/NextStep.svelte';
	import StepList from '#lib/components/StepList.svelte';
	import { habitCount } from '#lib/today.ts';
	import { formatMoney } from '#lib/money.ts';
	import MealLog from '#lib/components/MealLog.svelte';
	import WaterLog from '#lib/components/WaterLog.svelte';
	import { foodSummary } from '#lib/food.ts';
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { keepFormThen } from '#lib/forms.ts';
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

	// The steps, in order, each with a few words on where it stands.
	const habits = $derived(habitCount(data.habits));
	const steps = $derived([
		{ key: 'checkin', label: 'Check in', note: data.checkin ? 'saved' : 'not yet' },
		...(data.habits.length ? [{ key: 'habits', label: 'Habits', note: `${habits.done} of ${habits.total}` }] : []),
		{ key: 'food', label: 'Food today', note: `${data.meals.length} logged` },
		{ key: 'sort', label: 'Sort new items', note: toSort.length ? `${toSort.length} to go` : 'clear' },
		{ key: 'leftovers', label: 'Today’s leftovers', note: left.length ? `${left.length} to place` : 'none' }
	]);
	const noteOf = (key: string) => steps.find((s) => s.key === key)?.note ?? '';
	const numberOf = (key: string) => steps.findIndex((s) => s.key === key) + 1;
	// You start at the check-in, or just after it when tonight's is already saved.
	let at = $state(untrack(() => (data.checkin ? steps[1].key : 'checkin')));
	/** Next: on to the step after this one. After the last, every step is folded and the end is in view. */
	function nextAfter(key: string) {
		at = steps[numberOf(key)]?.key ?? 'end';
	}
	const nextLabel = (key: string) => steps[numberOf(key)]?.label ?? '';
</script>

{#snippet next(key: string)}
	<div class="onward"><button type="button" class="lead" onclick={() => nextAfter(key)}>Next: {nextLabel(key)} →</button></div>
{/snippet}

<main class="page">
	<PageHead title="Nightly review" sub="one step at a time" />
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<div class="cols">
	<div class="col">
	<Fold key="nightly-checkin" title="{numberOf('checkin')} · Check in" note={noteOf('checkin')} guide={at === 'checkin'} keep>
		<form method="POST" action="?/checkin" use:enhance={keepFormThen((said) => { if (said && !said.bad) nextAfter('checkin'); })} class="checkin">
			{#each [['mood', 'Mood'], ['energy', 'Energy'], ['sleep_quality', 'Sleep quality']] as [field, text] (field)}
				<div class="scale" role="group" aria-label={text}>
					<span class="lab">{text}</span>
					{#each [1, 2, 3, 4, 5] as n (n)}
						<label><input type="radio" name={field} value={n} checked={(data.checkin as Record<string, unknown> | null)?.[field] === n} /><span>{n}</span></label>
					{/each}
				</div>
			{/each}
			<label class="hours">Sleep last night (hours) <input type="number" name="sleep_hours" step="0.5" min="0" max="24" value={data.checkin?.sleep_hours ?? ''} /></label>
			<div class="onward">
				<button class="lead">{data.checkin ? 'Update check-in' : 'Save check-in'}</button>
				<button type="button" class="ghost" onclick={() => nextAfter('checkin')}>Skip for tonight</button>
			</div>
		</form>
	</Fold>

	{#if data.habits.length}
		<Fold key="nightly-habits" title="{numberOf('habits')} · Habits" note={noteOf('habits')} guide={at === 'habits'}>
			<p class="small">Tap a box to tick it done; tap again to untick. Skip means not tonight, and it won’t count against you.</p>
			<HabitGrid routines={data.habits} />
			{@render next('habits')}
		</Fold>
	{/if}

	<Fold key="nightly-food" title="{numberOf('food')} · Food today" note={noteOf('food')} guide={at === 'food'} keep>
		<!-- Batch L-1: the food side of the day in one line (meals by grade, and water). -->
		<p class="small food-line">{foodLine}</p>
		<MealLog day={data.today} meals={data.meals} />
		<WaterLog glasses={data.water.glasses} goal={data.water.goal} />
		{@render next('food')}
	</Fold>

	<Fold key="nightly-sort" title="{numberOf('sort')} · Sort new items" note={noteOf('sort')} guide={at === 'sort'} keep>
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
		{@render next('sort')}
	</Fold>

	<Fold key="nightly-leftovers" title="{numberOf('leftovers')} · Today’s leftovers" note={noteOf('leftovers')} guide={at === 'leftovers'} keep>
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
								<button class="lead">Tomorrow</button>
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

	<!-- The end of the review: one next step. -->
	{#if data.tomorrowSet}
		<NextStep done title="Tomorrow is set" note="planned and confirmed" />
		<p class="small"><a href="/plan?day=tomorrow">Look at tomorrow’s plan</a></p>
	{:else}
		<a class="next ui-btn go lg" href="/plan?day=tomorrow">Next: plan tomorrow →</a>
		<p class="small">On the next screen, bump things across from the Dump, crown the frog, watch the load check, then press Confirm tomorrow.</p>
	{/if}
	</div>

	<!-- Where you are tonight. On a PC it sits beside the steps; on a phone it is two quiet lines on top. -->
	<aside class="col tonight" aria-label="Tonight">
		<p class="ui-label">Tonight</p>
		<p class="lit-today"><span class="mark on" aria-hidden="true"></span> {data.litToday} lit today{data.litToday ? '. Nice.' : ' so far.'}</p>
		{#if data.billsTomorrow.length}
			<p class="bills"><a href="/money/plan?tab=bills">Bills due tomorrow:</a> {data.billsTomorrow.map((b) => `${b.name} ${formatMoney(b.cents)}`).join(', ')}</p>
		{/if}
		<div class="list"><StepList {steps} {at} onpick={(key) => (at = key)} after={{ label: 'Plan tomorrow', note: data.tomorrowSet ? 'set ✓' : 'then confirm' }} /></div>
	</aside>
	</div>
</main>

<style>
	.lit-today { display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0 0.5rem; font-size: var(--t-body); }
	.lit-today .mark { pointer-events: none; }
	/* The steps on the left; where you are tonight on the right (on top on a phone). */
	.cols { display: grid; gap: 0 var(--gap-3); }
	.col { min-width: 0; }
	.tonight { order: -1; }
	.tonight .ui-label { display: none; }
	.list { display: none; }
	@media (min-width: 900px) {
		.cols { grid-template-columns: minmax(0, 1fr) 19rem; align-items: start; }
		.tonight { order: 0; position: sticky; top: 4.5rem; margin-top: var(--gap-3); padding: 0.7rem 1rem 0.8rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
		.tonight .ui-label { display: block; margin: 0 0 0.4rem; }
		.list { display: block; margin: 0.6rem 0 0; padding: 0.5rem 0 0; border-top: 1px solid var(--line); }
	}
	ul { padding: 0; margin: 0; }
	ul li { list-style: none; padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
	.title { font-weight: 500; }
	.meta, .small { font-size: var(--t-body); color: var(--muted); }
	.btns { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.4rem; }
	.btns button { min-height: var(--ctl-sm); padding: 0 0.7rem; }
	/* Each step ends with its way on. */
	.onward { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.75rem; }
	.checkin { display: grid; gap: 0.4rem; }
	.scale { display: flex; align-items: center; gap: 0.3rem; }
	.scale .lab { width: 6.5rem; font-size: var(--t-body); }
	.scale input { position: absolute; opacity: 0; width: 0; height: 0; }
	.scale label span { display: grid; place-items: center; width: 1.9rem; height: 1.6rem; border: 1px solid var(--line); font-family: var(--font-mono); font-size: var(--t-small); cursor: pointer; }
	.scale input:checked + span { background: var(--pick-bg); color: var(--pick-ink); border-color: var(--pick-line); }
	.scale input:focus-visible + span { outline: 2px solid var(--accent); }
	.hours { display: grid; gap: 0.2rem; font-size: var(--t-small); color: var(--muted); max-width: 12rem; }
	.sort-card { display: grid; gap: 0.4rem; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem; }
	.q { font-size: var(--t-body); font-style: italic; color: var(--text); }
	.date { display: grid; gap: 0.2rem; font-size: var(--t-small); color: var(--muted); max-width: 12rem; }
	.next { display: flex; margin-top: var(--gap-3); }
	.bills { font-family: var(--font-mono); font-size: var(--t-small); color: var(--hot-text); margin: 0 0 0.5rem; }
	.bills a { color: inherit; }
</style>
