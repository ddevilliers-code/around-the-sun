<script lang="ts">
	// Batch Z-2 (24 Dec 2026): Today at a glance. The day strip, four numbers, the morning
	// check-in as three steps, then a desk: the frog and today's tasks, habits with their last
	// seven days, and your day's timeline, ending with one next step. The same six sections
	// with the same keys as before, so each still folds and search still lands on them.
	import PageHead from '#lib/components/PageHead.svelte';
	import TaskRow from '#lib/components/TaskRow.svelte';
	import HabitGrid from '#lib/components/HabitGrid.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import WorkBlock from '#lib/components/WorkBlock.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import DayBlocks from '#lib/components/DayBlocks.svelte';
	import MorningCheckin from '#lib/components/MorningCheckin.svelte';
	import Tile from '#lib/components/Tile.svelte';
	import NextStep from '#lib/components/NextStep.svelte';
	import { shortDate } from '#lib/days.ts';
	import { formatMoney } from '#lib/money.ts';
	import { duration } from '#lib/load-check.ts';
	import { hoursText } from '#lib/week-board.ts';
	import { minutesNowIn } from '#lib/day-blocks.ts';
	import { fixedLeft, freeLeft, habitCount, habitNote } from '#lib/today.ts';
	import type { PageProps } from './$types';
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import { addLine, keepForm } from '#lib/forms.ts';
	import GoogleSync from '#lib/components/GoogleSync.svelte';

	let { data, form }: PageProps = $props();

	// The time now (minutes into the day, where you are), kept current each minute.
	// svelte-ignore state_referenced_locally
	let now = $state(data.nowMinutes);
	onMount(() => {
		// The daily bank read can start from Today too, quietly in the background (batch D-1).
		if (data.bankSyncDue) fetch('/money/sync', { method: 'POST' }).then((r) => r.json()).then((j) => j.ran && invalidateAll()).catch(() => {});
		const look = () => (now = minutesNowIn(data.timeZone, new Date(), data.dayEndsAt));
		look();
		const t = setInterval(look, 60_000);
		return () => clearInterval(t);
	});

	// The four numbers. Each says where it comes from; the sums are in src/lib/today.ts.
	const left = $derived(data.counts.total - data.counts.done);
	const habits = $derived(habitCount(data.routines));
	const free = $derived(freeLeft(data.wake, data.sleep, data.events, now));
	const fixed = $derived(data.timeline.filter((b) => b.kind === 'event'));
	const stillFixed = $derived(fixedLeft(data.events, now));

	// "Add a task for today": it shows straight away, greyed until saved, and the cursor stays in
	// the line for the next one. Saved by the same plain add Capture uses (no AI).
	let saving = $state<string[]>([]);
	const quickAdd = addLine({
		start: (title) => (saving = [...saving, title]),
		end: (title) => (saving = saving.filter((t) => t !== title))
	});
	// The title row's "+ Add" puts the cursor in that line (opening the section if it's folded).
	async function addHere() {
		if (!document.getElementById('add-today')) await goto('?fold=today-tasks', { replace: true, reset: false });
		await tick();
		const box = document.getElementById('add-today');
		box?.scrollIntoView({ block: 'center' });
		box?.focus();
	}
</script>

<GoogleSync due={data.googleDue} />
<main class="page">
	<PageHead title="Today" sub="{shortDate(data.today)}{data.plannedLastNight ? ' · planned last night ✓' : ''}" inline>
		{#snippet actions()}
			<a class="ui-btn plan-link" href="/plan">Plan the day</a>
			<button type="button" onclick={addHere} aria-label="Add a task for today"><span aria-hidden="true">+</span><span class="word">&nbsp;Add</span></button>
		{/snippet}
	</PageHead>
	<DayBlocks wake={data.wake} sleep={data.sleep} events={data.events} timeZone={data.timeZone} dayEndsAt={data.dayEndsAt} />
	{#if data.isSunday}<a class="weekly attention" href="/review">It’s Sunday: your weekly review →</a>{/if}
	{#if data.feedProblem}<a class="weekly attention" href="/money/setup">Bank feed stopped ({data.feedProblem}): tap to fix →</a>{/if}
	{#each data.bankFixes as line, i (i)}<a class="weekly attention" href="/money/setup">{line} →</a>{/each}
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<div class="tiles" class:four={data.safeCents !== null}>
		<Tile
			label="Tasks"
			value="{data.counts.done} of {data.counts.total}"
			unit="done"
			bar={data.counts.total ? (data.counts.done / data.counts.total) * 100 : null}
			note={!data.counts.total ? 'Nothing on today yet' : !left ? 'All done for today' : `${left} to go · about ${hoursText(data.openMinutes)} · estimate`}
		/>
		<Tile
			label="Habits"
			value={habits.total ? `${habits.done} of ${habits.total}` : '0'}
			blocks={habits.total ? { on: habits.done, of: habits.total } : null}
			note={data.hasHabits ? habitNote(data.routines) : 'None switched on yet'}
		/>
		<Tile label="Free time" value={hoursText(free)} unit="left today" note="{stillFixed} fixed to come · awake till {data.sleep} · estimate" extra={data.safeCents !== null} />
		{#if data.safeCents !== null}
			<Tile label="Safe to spend" value={formatMoney(data.safeCents)} unit="till payday" note="From Money · an estimate" low={data.safeCents < 0} href="/money" />
		{/if}
	</div>

	{#if data.checkin}
		<MorningCheckin picks={data.checkin.picks} onToday={data.checkin.onToday} toSort={data.toSortCount} fixed={fixed.map((b) => ({ starts: b.starts, ends: b.ends, title: b.title ?? '' }))} />
	{/if}

	<div class="desk">
		<div class="col a">
			<Fold key="today-frog" title="The frog" note={data.frog && !data.frog.done_at ? 'the one that makes today a win' : ''}>
				{#if data.frog}
					<!-- The frog needs you until it's done: corner brackets and a slow glow. -->
					<ul class="frog-panel brackets" class:attention={!data.frog.done_at}>
						<TaskRow task={data.frog} categories={data.categories} goals={data.goals} place="today" today={data.today} />
					</ul>
					{#if data.frogGoal}<p class="towards"><span class="trace"></span>FEEDS GOAL → {data.frogGoal.toUpperCase()}</p>{/if}
				{:else if data.shiftFrog}
					{@const b = data.blocks.find((x) => x.id === data.shiftFrog)!}
					<WorkBlock block={b} tasks={data.nested.filter((t) => t.block_id === b.id)} frog />
					<p class="small">Your shift is today’s frog. Pick a task with 🐸 if you’d rather.</p>
				{:else}
					<p class="small">No frog yet. Pick the one task that would make today a win: “more” on a task, then 🐸.</p>
				{/if}
			</Fold>

			{#if data.blocks.some((b) => b.id !== data.shiftFrog)}
				<Fold key="today-work" title="Work">
					{#each data.blocks.filter((b) => b.id !== data.shiftFrog) as b (b.id)}
						<WorkBlock block={b} tasks={data.nested.filter((t) => t.block_id === b.id)} />
					{/each}
				</Fold>
			{/if}

			<Fold key="today-tasks" title="Also today" note="{data.todo.length}{data.energy ? ` · ${data.energy} energy first` : ''}">
				<form method="POST" action="?/capture" class="quick" use:enhance={quickAdd}>
					<input type="hidden" name="day" value="today" />
					<span class="plus" aria-hidden="true">+</span>
					<input id="add-today" name="title" placeholder="Add a task for today" maxlength="200" autocomplete="off" required aria-label="Add a task for today" />
					<button class="sm">Add</button>
				</form>
				{#if data.comingUp.length}
					<!-- Batch L-1: repeats set to "show it early", before they're due. -->
					<div class="coming">
						<p class="small">Coming up (shown early so there’s time):</p>
						<ul>
							{#each data.comingUp as t (t.id)}
								<li><span>{t.title}</span> <span class="due">due {shortDate(t.due_date ?? '')}</span>
									<form method="POST" action="?/today" use:enhance={keepForm}><input type="hidden" name="id" value={t.id} /><button class="sm">Put on today</button></form>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
				{#if data.todo.length === 0 && !saving.length}
					<p class="small">Nothing else on today. Pull things in from the <a href="/week">week board</a>, or bump them across on the <a href="/plan">day planner</a>.</p>
				{/if}
				<ul>
					{#each saving as title, i (i)}
						<li class="saving">{title} <span class="small">saving…</span></li>
					{/each}
					{#each data.todo as task (task.id)}
						<TaskRow {task} categories={data.categories} goals={data.goals} place="today" today={data.today} />
					{/each}
				</ul>
			</Fold>
		</div>

		<div class="col b">
			<Fold key="today-habits" title="Habits" note={habits.total ? `${habits.done} of ${habits.total}` : ''}>
				{#snippet aside()}<a class="manage" href="/habits">Manage ›</a>{/snippet}
				{#if !data.hasHabits}
					<p class="small">No habits yet. <a href="/habits">Switch some on</a> from the starter list or add your own.</p>
				{:else if data.routines.length === 0}
					<p class="small">No habits due today.</p>
				{:else}
					<HabitGrid routines={data.routines} minutes={data.habitMinutes} />
					{#if data.weeklyShop}
						<!-- Batch P-1: the weekly shop opens the shopping list. -->
						<p class="small"><a href="/food#shopping">Weekly shop: {data.weeklyShop.toBuy === null ? 'open the shopping list' : `${data.weeklyShop.toBuy} to buy`}</a></p>
					{/if}
					{#if data.habitDay.unset}
						<!-- Batch L-2: habit blocks sit at their set times (Settings → Awake hours) in "Your day"; the ones with no time say so. -->
						<p class="small">{data.habitDay.unset} with no time set</p>
					{/if}
					<!-- Batch T-1: a quiet line when the night routine runs past bedtime. -->
					{#if data.pastBed}<p class="small">Night habits end {data.pastBed} min after bedtime.</p>{/if}
				{/if}
			</Fold>

			{#if data.done.length}
				<Fold key="today-done" title="Done" note={String(data.done.length)} open={false}>
					<ul>
						{#each data.done as task (task.id)}
							<TaskRow {task} categories={data.categories} goals={data.goals} place="today" today={data.today} />
						{/each}
					</ul>
				</Fold>
			{/if}
		</div>

		<div class="col c">
			{#if data.timeline.length}
				<Fold key="today-fixed" title="Your day" note="{fixed.length} fixed">
					<ul class="timeline">
						<!-- (Named by place: two things can start at the same time.) -->
						{#each data.timeline as b, i (i)}
							<li class={b.kind}>
								<span class="when">{b.starts}–{b.ends}</span>
								<span class="what">{b.kind === 'event' ? b.title : `free · ${duration(b.minutes)}`}</span>
							</li>
						{/each}
					</ul>
				</Fold>
			{/if}
			<NextStep title="Wrap up the day" note="the nightly review, tonight" href="/plan/review" />
		</div>
	</div>
	<p class="small leave-room">Leave room for yourself.</p>
</main>

<style>
	.plan-link { font-weight: 700; }
	.tiles { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--gap-3); margin-top: var(--gap-3); }
	.desk { display: grid; gap: 0 var(--gap-3); align-items: start; }
	.col { min-width: 0; }
	@media (min-width: 900px) {
		.desk { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-areas: 'a b' 'a c'; grid-template-rows: auto 1fr; }
		.col.a { grid-area: a; } .col.b { grid-area: b; } .col.c { grid-area: c; }
	}
	@media (min-width: 1250px) {
		.desk { grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr) minmax(0, 0.92fr); grid-template-areas: 'a b c'; grid-template-rows: auto; }
	}
	@media (max-width: 599px) {
		.tiles { gap: var(--gap-2); }
		/* A phone has room for three: with the money number showing, free time waits for a wider screen. */
		.tiles.four :global(.tile.extra) { display: none; }
		/* The money tile has the longest label and figure, so it gets a little more of the row. */
		.tiles.four { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr); }
		.plan-link, .word { display: none; }
	}
	.frog-panel { padding: 0.15rem 0.3rem; margin: 0.2rem 0 0; }
	.trace { display: inline-block; width: 18px; height: 2px; background: var(--trace); vertical-align: middle; margin-right: 0.5rem; }
	ul { padding: 0; margin: 0; }
	.small { margin: 0.4rem 0; font-size: var(--t-small); color: var(--muted); }
	.manage { font-size: var(--t-small); color: var(--muted); text-decoration: none; }
	.manage:hover { color: var(--text); }
	.towards { font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); margin: 0.5rem 0 0; }
	.weekly { display: block; margin: var(--gap-2) 0 0; padding: 0.5rem 0.75rem; background: var(--panel); color: var(--hot-text); text-decoration: none; font-family: var(--font-mono); font-size: var(--t-small); letter-spacing: 0.06em; text-transform: uppercase; }
	/* One line to add a task for today: a dashed line until you type in it. */
	.quick { display: flex; align-items: center; gap: 0.4rem; margin: 0.15rem 0 0.25rem; padding: 0 0.25rem 0 0.6rem; border: 1px dashed var(--line); border-radius: var(--radius); }
	.quick:focus-within { border-style: solid; border-color: var(--accent); }
	/* The field has no ring of its own (it is the whole line), so the line wears the app's ring. */
	.quick:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
	.quick .plus { color: var(--muted); font-weight: 700; }
	.quick input { flex: 1; min-width: 0; min-height: var(--ctl-sm); padding: 0; border: none; background: none; color: var(--text); outline: none; }
	.quick button { visibility: hidden; border-color: transparent; background: none; color: var(--accent-text); }
	.quick:focus-within button { visibility: visible; }
	.saving { list-style: none; padding: 0.4rem 0.7rem; color: var(--muted); font-size: var(--t-body); }
	.timeline li { list-style: none; display: flex; gap: 0.6rem; align-items: baseline; padding: 0.22rem 0 0.22rem 0.5rem; font-size: var(--t-body); min-width: 0; }
	.timeline li + li { margin-top: 2px; }
	.timeline .when { flex: none; font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); }
	.timeline .what { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.timeline li.event { font-weight: 600; border-left: 2px solid var(--accent); }
	.timeline li.free { color: var(--accent-text); border-left: 2px dashed var(--line); }
	.leave-room { margin-top: 1.5rem; text-align: center; }
	.coming { margin-bottom: 0.5rem; padding: 0.4rem 0.6rem; border-left: 3px solid var(--hot); background: var(--panel-2); }
	.coming p { margin: 0 0 0.3rem; }
	.coming li { list-style: none; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; padding: 0.2rem 0; }
	.coming .due { font-size: var(--t-small); color: var(--hot-text); }
	.coming form { display: contents; }
	.coming button { margin-left: auto; }
</style>
