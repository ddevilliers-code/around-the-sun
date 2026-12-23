<script lang="ts">
	import TaskRow from '#lib/components/TaskRow.svelte';
	import HabitGrid from '#lib/components/HabitGrid.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import WorkBlock from '#lib/components/WorkBlock.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import DayBlocks from '#lib/components/DayBlocks.svelte';
	import MorningCheckin from '#lib/components/MorningCheckin.svelte';
	import { shortDate } from '#lib/days.ts';
	import { formatMoney } from '#lib/money.ts';
	import { duration } from '#lib/load-check.ts';
	import type { PageProps } from './$types';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import { keepForm } from '#lib/forms.ts';
	import GoogleSync from '#lib/components/GoogleSync.svelte';

	let { data, form }: PageProps = $props();
	// The daily bank read can start from Today too, quietly in the background (batch D-1).
	onMount(() => {
		if (data.bankSyncDue) fetch('/money/sync', { method: 'POST' }).then((r) => r.json()).then((j) => j.ran && invalidateAll()).catch(() => {});
	});
</script>

<GoogleSync due={data.googleDue} />
<main>
	<div class="top">
		<h1>Today</h1>
		<span class="date">{shortDate(data.today).toUpperCase()}</span>
	</div>
	<DayBlocks wake={data.wake} sleep={data.sleep} events={data.events} timeZone={data.timeZone} />
	{#if data.plannedLastNight}<p class="planned">PLANNED LAST NIGHT ✓</p>{/if}
	{#if data.isSunday}<a class="weekly attention" href="/review">It’s Sunday: your weekly review →</a>{/if}
	{#if data.safeCents !== null}<a class="safe" class:low={data.safeCents < 0} href="/money">Safe to spend till payday: {formatMoney(data.safeCents)}</a>{/if}
	{#if data.feedProblem}<a class="weekly attention" href="/money/setup">Bank feed stopped ({data.feedProblem}): tap to fix →</a>{/if}
	{#each data.bankFixes as line (line)}<a class="weekly attention" href="/money/setup">{line} →</a>{/each}
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />
	{#if data.checkin}
		<MorningCheckin picks={data.checkin.picks} onToday={data.checkin.onToday} fixed={data.timeline.filter((b) => b.kind === 'event').map((b) => ({ starts: b.starts, ends: b.ends, title: (b.kind === 'event' ? b.title : '') ?? '' }))} />
	{/if}

	<div class="areas">
	<div class="area fixed">
	{#if data.timeline.length}
		<Fold key="today-fixed" title="Fixed today">
			<ul class="timeline">
				{#each data.timeline as b (b.starts + b.kind)}
					<li class={b.kind}>
						<span class="when">{b.starts}–{b.ends}</span>
						<span>{b.kind === 'event' ? b.title : `free · ${duration(b.minutes)}`}</span>
					</li>
				{/each}
			</ul>
		</Fold>
	{/if}
	</div>

	<div class="area frog">
	<Fold key="today-frog" title="The frog" note={data.frog && !data.frog.done_at ? '// awaiting you' : ''}>
		{#if data.frog}
			<!-- The frog needs you until it's done: corner brackets and a slow glow. -->
			<ul class="frog-panel brackets" class:attention={!data.frog.done_at}>
				<TaskRow task={data.frog} categories={data.categories} goals={data.goals} place="today" />
			</ul>
			{#if data.frogGoal}<p class="towards"><span class="trace"></span>FEEDS GOAL → {data.frogGoal.toUpperCase()}</p>{/if}
		{:else if data.shiftFrog}
			{@const b = data.blocks.find((x) => x.id === data.shiftFrog)!}
			<WorkBlock block={b} tasks={data.nested.filter((t) => t.block_id === b.id)} frog />
			<p class="small">Your shift is today’s frog. Pick a task with 🐸 if you’d rather.</p>
		{:else}
			<p class="small">No frog yet. Pick the one task that would make today a win and press “Make frog”.</p>
		{/if}
	</Fold>
	</div>

	<div class="area habits">
	<Fold key="today-habits" title="Habits">
		{#snippet aside()}<a class="manage" href="/habits">Manage</a>{/snippet}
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
			{#if data.habitDay.blocks.length || data.habitDay.unset}
				<!-- Batch L-2: habit blocks at their set times (Settings → Awake hours); also in the timeline. -->
				<p class="small">{data.habitDay.blocks.map((b) => `${b.title} ${b.starts}–${b.ends}`).join(' · ')}{data.habitDay.unset ? `${data.habitDay.blocks.length ? ' · ' : ''}${data.habitDay.unset} with no time set` : ''}</p>
			{/if}
			<!-- Batch T-1: a quiet line when the night routine runs past bedtime. -->
			{#if data.pastBed}<p class="small">Night habits end {data.pastBed} min after bedtime.</p>{/if}
		{/if}
	</Fold>
	</div>

	<div class="area work">
	{#if data.blocks.some((b) => b.id !== data.shiftFrog)}
		<Fold key="today-work" title="Work">
			{#each data.blocks.filter((b) => b.id !== data.shiftFrog) as b (b.id)}
				<WorkBlock block={b} tasks={data.nested.filter((t) => t.block_id === b.id)} />
			{/each}
		</Fold>
	{/if}
	</div>

	<div class="area tasks">
	<Fold key="today-tasks" title="Also today" note={data.energy ? `// ${data.energy} energy first` : ''}>
		{#if data.comingUp.length}
			<!-- Batch L-1: repeats set to "show it early", before they're due. -->
			<div class="coming">
				<p class="small">Coming up (shown early so there’s time):</p>
				<ul>
					{#each data.comingUp as t (t.id)}
						<li><span>{t.title}</span> <span class="due">due {shortDate(t.due_date ?? '')}</span>
							<form method="POST" action="?/today" use:enhance={keepForm}><input type="hidden" name="id" value={t.id} /><button class="plain">Put on today</button></form>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if data.todo.length === 0}
			<p class="small">Nothing else on today. Pull things in from the <a href="/week">week board</a>, or bump them across on <a href="/plan">Tasks</a>.</p>
		{/if}
		<ul>
			{#each data.todo as task (task.id)}
				<TaskRow {task} categories={data.categories} goals={data.goals} place="today" />
			{/each}
		</ul>
	</Fold>
	</div>

	<div class="area done">
	{#if data.done.length}
		<Fold key="today-done" title="Done ({data.done.length})" open={false}>
			<ul>
				{#each data.done as task (task.id)}
					<TaskRow {task} categories={data.categories} goals={data.goals} place="today" />
				{/each}
			</ul>
		</Fold>
	{/if}
	</div>

	</div>
	<p class="small leave-room">Leave room for yourself.</p>
</main>

<style>
	.top { display: flex; justify-content: space-between; align-items: baseline; margin-top: 0.5rem; }
	.top h1 { margin: 0; font-size: 1.9rem; }
	.frog-panel { background: var(--panel); padding: 0.4rem 0.6rem; margin: 0; }
	.trace { display: inline-block; width: 18px; height: 2px; background: var(--trace); vertical-align: middle; margin-right: 0.5rem; }
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	.areas { display: grid; gap: 0 2.5rem; }
	.area { min-width: 0; }
	@media (min-width: 1200px) {
		main { max-width: 72rem; }
		.areas { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); grid-template-areas: 'frog fixed' 'work habits' 'tasks habits' 'done habits'; align-items: start; }
		.area.frog { grid-area: frog; } .area.fixed { grid-area: fixed; } .area.habits { grid-area: habits; }
		.area.work { grid-area: work; } .area.tasks { grid-area: tasks; } .area.done { grid-area: done; }
	}
	.date { font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); }
	ul { padding: 0; margin: 0; }
	.small { font-size: 0.9rem; color: var(--muted); }
	.manage { font-size: 0.8rem; color: var(--muted); }
	.towards { font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); margin: 0.5rem 0 0; }
	.weekly { display: block; margin: 0 0 0.75rem; padding: 0.55rem 0.75rem; background: var(--panel); color: var(--hot-text); text-decoration: none; font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.06em; text-transform: uppercase; }
	.safe { display: block; margin: 0 0 0.75rem; color: var(--muted); text-decoration: none; font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.06em; }
	.safe.low { color: var(--hot-text); }
	.planned { color: var(--accent-text); font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.1em; margin: 0 0 0.5rem; }
	.timeline li { list-style: none; display: flex; gap: 0.75rem; padding: 0.35rem 0; font-size: 0.9rem; }
	.timeline .when { font-variant-numeric: tabular-nums; color: var(--muted); min-width: 6.5rem; }
	.timeline li.event { font-weight: 600; border-left: 3px solid var(--muted); padding-left: 0.5rem; }
	.timeline li.free { color: var(--accent-text); border-left: 3px dashed var(--accent); padding-left: 0.5rem; }
	.leave-room { margin-top: 2.5rem; text-align: center; }
	.coming { margin-bottom: 0.5rem; padding: 0.4rem 0.6rem; border-left: 3px solid var(--hot); background: var(--panel); }
	.coming p { margin: 0 0 0.3rem; }
	.coming li { list-style: none; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; padding: 0.2rem 0; }
	.coming .due { font-size: 0.8rem; color: var(--hot-text); }
	.coming form { display: contents; }
	.coming button { font: inherit; font-size: 0.85rem; min-height: 32px; padding: 0.3rem 0.7rem; border-radius: var(--radius); border: 1px solid var(--line); background: none; color: var(--text); cursor: pointer; margin-left: auto; }
</style>
