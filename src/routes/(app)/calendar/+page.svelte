<script lang="ts">
	// Calendar tab (batch C part 1): plan the month. Each day shows its work blocks and
	// events as small bars; tap a day to see it underneath and add work or an event there.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { keepForm } from '#lib/forms.ts';
	import type { SubmitFunction } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import WorkBlock from '#lib/components/WorkBlock.svelte';
	import WorkForm from '#lib/components/WorkForm.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import RankFlag from '#lib/components/RankFlag.svelte';
	import TaskEdit from '#lib/components/TaskEdit.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import GoogleSync from '#lib/components/GoogleSync.svelte';
	import { addDays, habitScheduledOn, WEEKDAYS } from '#lib/recurrence.ts';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	const monthName = $derived(`${MONTHS[Number(data.month.slice(5, 7)) - 1]} ${data.month.slice(0, 4)}`);
	const days = $derived.by(() => {
		const out: string[] = [];
		for (let d = data.gridFrom; d <= data.gridTo; d = addDays(d, 1)) out.push(d);
		return out;
	});
	const vq = $derived(data.view === 'week' ? 'v=week&' : '');
	const query = $derived(`${vq}m=${data.month}&d=${data.picked}&`);
	const weekTitle = $derived(`${shortDate(data.gridFrom)} – ${shortDate(data.gridTo)}`);
	const act = (name: string) => `?${query}/${name}`;
	const hm = (t: string | null) => (t ? t.slice(0, 5).replace(/^0/, '').replace(':00', '') : '');
	const blocksOn = (d: string) => data.blocks.filter((b) => b.day === d);
	const eventsOn = (d: string) => data.events.filter((e) => e.day === d);
	const googleOn = (d: string) => data.google.filter((e) => e.day === d);
	// Batch P-1: habits with a set time, on the days they fall.
	const habitsOn = (d: string) => data.timedHabits.filter((h) => habitScheduledOn(h, d));
	const endOf = (at: string, minutes: number | null) => { const m = Number(at.slice(0, 2)) * 60 + Number(at.slice(3, 5)) + (minutes ?? 0); return `${String(Math.floor(Math.min(m, 1439) / 60)).padStart(2, '0')}:${String(Math.min(m, 1439) % 60).padStart(2, '0')}`; };
	// Dated tasks (batch D-2): due, planned for the day, or a coming repeat. A finished one shows
	// on its due day only, except the one a search result sent you here for (batch Y-1): that one
	// shows on the day it was planned for too, so the result has something to open.
	const asked = $derived(page.url.searchParams.get('show') ?? '');
	const tasksOn = (d: string) => data.tasks.filter((x) => x.day === d && !(x.task.done_at && x.kind !== 'due' && x.task.id !== asked));
	// Everything for one day cell, in one list, so a busy day shows 4 bars and "+N more".
	const barsOn = (d: string) => [
		...blocksOn(d).map((b) => ({ key: 'b' + b.id, cls: `work ${b.kind}${b.done_at ? ' done' : ''}`, text: `${b.title} ${b.starts ? `${hm(b.starts)}–${hm(b.ends)}` : ''}` })),
		...eventsOn(d).map((e) => ({ key: 'e' + e.id, cls: 'event', text: `${hm(e.starts)} ${e.title}` })),
		...habitsOn(d).map((h) => ({ key: 'h' + h.id, cls: 'event habit', text: `${hm(h.at)} ${h.name}` })),
		...tasksOn(d).map((x) => ({ key: `t${x.task.id}${x.kind}`, cls: `task ${x.kind}${x.task.done_at ? ' done' : ''}`, text: `${x.kind === 'repeat' ? '↻ ' : ''}${x.task.title}` })),
		...googleOn(d).map((e) => ({ key: 'g' + e.id, cls: 'google', text: `G ${e.starts ? hm(e.starts) : ''} ${e.title}` }))
	];
	let editingTask = $state<string | null>(null);
	const kindLabel = { due: 'due', planned: 'planned for this day', repeat: '↻ repeats' } as const;
	// A custom "after I tick it" repeat can't know its next date until it's ticked: say it's a guess.
	const kindText = (x: (typeof data.tasks)[number]) =>
		x.kind === 'repeat' && x.task.repeat_kind === 'every' && x.task.repeat_after_done ? '↻ expected (if ticked on its due day)' : kindLabel[x.kind];

	let adding = $state<'' | 'work' | 'event' | 'task'>('');
	const quiet: SubmitFunction = keepForm;
	const closeOnSave: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: result.type === 'success' });
		if (result.type === 'success') adding = '';
	};
</script>

<GoogleSync due={!!data.googleSync?.due} />
<main>
	<div class="head">
		<h1>Scheduled</h1>
		<nav class="months" aria-label="Month">
			{#if data.view === 'week'}
				<a href="?v=week&d={addDays(data.gridFrom, -7)}" aria-label="Previous week">‹</a>
				<span>{weekTitle}</span>
				<a href="?v=week&d={addDays(data.gridFrom, 7)}" aria-label="Next week">›</a>
				<a class="today" href="/calendar?v=week">Today</a>
			{:else}
				<a href="?m={data.prev}" aria-label="Previous month">‹</a>
				<span>{monthName}</span>
				<a href="?m={data.next}" aria-label="Next month">›</a>
				<a class="today" href="/calendar">Today</a>
			{/if}
		</nav>
		<!-- Batch L-1: Week | Month switch. -->
		<nav class="views" aria-label="View">
			<a href="?v=week&d={data.picked}" aria-current={data.view === 'week' ? 'page' : undefined}>Week</a>
			<a href="?m={data.month}&d={data.picked}" aria-current={data.view === 'month' ? 'page' : undefined}>Month</a>
		</nav>
	</div>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} base="?{query}" />

	{#if data.view === 'week'}
		<ul class="week" aria-label={weekTitle}>
			{#each days as d (d)}
				<li>
					<a href="?v=week&d={d}" class="wday" class:now={d === data.today} class:picked={d === data.picked} aria-current={d === data.picked ? 'date' : undefined}>
						<span class="wn">{shortDate(d)}</span>
						{#each barsOn(d) as x (x.key)}<span class="wbar {x.cls}">{x.text}</span>{/each}
						{#if !barsOn(d).length}<span class="wempty">Nothing on</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	{:else}
	<div class="grid" role="grid" aria-label={monthName}>
		{#each WEEKDAYS as w (w.value)}<div class="wd" role="columnheader">{w.short}</div>{/each}
		{#each days as d (d)}
			<a
				href="?m={data.month}&d={d}"
				class="day"
				class:out={d.slice(0, 7) !== data.month}
				class:now={d === data.today}
				class:picked={d === data.picked}
				aria-current={d === data.picked ? 'date' : undefined}
				aria-label="{shortDate(d)}: {blocksOn(d).length} work, {eventsOn(d).length} events, {tasksOn(d).length} tasks"
			>
				<span class="n">{Number(d.slice(8))}</span>
				{#each barsOn(d).slice(0, 4) as x (x.key)}<span class="bar {x.cls}">{x.text}</span>{/each}
				{#if barsOn(d).length > 4}<span class="more">+{barsOn(d).length - 4}<span class="more-word"> more</span></span>{/if}
			</a>
		{/each}
	</div>
	{/if}

	<Fold key="calendar-picked-day" title={shortDate(data.picked)} class="picked-day" keep>
		<div class="adds">
			<button type="button" aria-expanded={adding === 'work'} onclick={() => (adding = adding === 'work' ? '' : 'work')}>+ Work</button>
			<button type="button" aria-expanded={adding === 'event'} onclick={() => (adding = adding === 'event' ? '' : 'event')}>+ Event</button>
			<button type="button" aria-expanded={adding === 'task'} onclick={() => (adding = adding === 'task' ? '' : 'task')}>+ Task</button>
		</div>
		{#if adding === 'task'}
			<form method="POST" action={act('capture')} use:enhance={closeOnSave} class="task-form">
				<input type="hidden" name="due_date" value={data.picked} />
				<!-- svelte-ignore a11y_autofocus -->
				<input name="title" placeholder="What's due on {shortDate(data.picked)}?" maxlength="200" required aria-label="New task for this day" autofocus />
				<button>Add</button>
			</form>
		{:else if adding === 'work'}
			<WorkForm day={data.picked} kind={data.workKind} {query} onclose={() => (adding = '')} />
		{:else if adding === 'event'}
			<form method="POST" action={act('addEvent')} use:enhance={closeOnSave} class="event-form">
				<EventForm categories={data.categories} day={data.picked} />
				<button>Add event</button>
			</form>
		{/if}

		{#each blocksOn(data.picked) as b (b.id)}
			<WorkBlock block={b} {query} />
		{/each}
		{#if eventsOn(data.picked).length}
			<ul class="events">
				{#each eventsOn(data.picked) as e (e.id)}
					<li data-hit={e.id}>
						<span class="when">{e.starts.slice(0, 5)}–{e.ends.slice(0, 5)}</span>
						<span class="t">{e.title}</span>
						<form method="POST" action={act('removeEvent')} use:enhance={quiet}>
							<input type="hidden" name="id" value={e.id} />
							<button class="x" aria-label="Delete event: {e.title}">×</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
		{#if habitsOn(data.picked).length}
			<ul class="events">
				{#each habitsOn(data.picked) as h (h.id)}
					<li><span class="when">{h.at}{h.minutes ? `–${endOf(h.at, h.minutes)}` : ''}</span><span class="t">{h.name}</span><a class="tag" href="/habits" title="A habit with a set time: change it in Habits">habit</a></li>
				{/each}
			</ul>
		{/if}
		{#if googleOn(data.picked).length}
			<ul class="events">
				{#each googleOn(data.picked) as e (e.id)}
					<li class="g"><span class="when">{e.starts ? `${e.starts.slice(0, 5)}–${e.ends?.slice(0, 5)}` : 'all day'}</span><span class="t">{e.title}</span><span class="tag" title="From Google Calendar (read-only here)">G</span></li>
				{/each}
			</ul>
		{/if}
		{#if tasksOn(data.picked).length}
			<Fold key="calendar-due" title="Due / planned" level="h3" class="sub" keep>
			<ul class="tasks">
				{#each tasksOn(data.picked) as x (x.task.id + x.kind)}
					<li data-hit={x.task.id} class:done={!!x.task.done_at} class:ghost={x.kind === 'repeat'}>
						<div class="trow">
							{#if x.kind !== 'repeat'}
								<form method="POST" action={act('tick')} use:enhance={quiet} class="tickf">
									<input type="hidden" name="id" value={x.task.id} />
									<button class="tick hit" disabled={!!x.task.done_at} aria-label="Tick done: {x.task.title}">{x.task.done_at ? '✓' : ''}</button>
								</form>
							{/if}
							<span class="t">{x.task.title} <small>{kindText(x)}</small></span>
							{#if x.kind !== 'repeat' && !x.task.done_at}<RankFlag id={x.task.id} rank={x.task.rank} title={x.task.title} {query} />{/if}
							<button type="button" class="pen" aria-expanded={editingTask === x.task.id + x.kind} onclick={() => (editingTask = editingTask === x.task.id + x.kind ? null : x.task.id + x.kind)} aria-label="Edit: {x.task.title}">✏</button>
						</div>
						{#if editingTask === x.task.id + x.kind}
							<TaskEdit task={x.task} categories={data.categories} goals={data.goals} {query} submit={quiet} onclose={() => (editingTask = null)} narrow />
						{/if}
					</li>
				{/each}
			</ul>
			</Fold>
		{/if}
		{#if !blocksOn(data.picked).length && !eventsOn(data.picked).length && !googleOn(data.picked).length && !tasksOn(data.picked).length}
			<p class="small">Nothing on this day yet.</p>
		{/if}
		<!-- Batch S-1: one quiet line says how the sync is going. -->
		{#if data.googleSync}
			<p class="small">G = from Google Calendar (read-only here; change it in Google). {#if data.googleSync.problem}<a href="/settings?google=show">{data.googleSync.line}</a>{:else}{data.googleSync.line}{/if}</p>
		{:else}
			<p class="small">Google Calendar isn’t connected. <a href="/settings?google=show">Connect it in Settings</a>.</p>
		{/if}
	</Fold>
</main>

<style>
	main { max-width: 72rem; margin: 0 auto; padding: 0 0.75rem; }
	.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.5rem; }
	.months { display: flex; align-items: center; gap: 0.6rem; font-size: 0.95rem; }
	.months a { color: var(--muted); text-decoration: none; font-size: 1.2rem; padding: 0 0.3rem; }
	.months a.today { font-size: 0.75rem; font-family: var(--font-mono); text-transform: uppercase; letter-spacing: 0.06em; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.2rem 0.5rem; }
	.views { display: flex; gap: 0; margin-top: 0.4rem; }
	.views a { font-size: 0.85rem; padding: 0.3rem 0.9rem; border: 1px solid var(--line); color: var(--muted); text-decoration: none; }
	.views a:first-child { border-radius: var(--radius) 0 0 var(--radius); }
	.views a:last-child { border-radius: 0 var(--radius) var(--radius) 0; border-left: none; }
	.views a[aria-current='page'] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.week { list-style: none; padding: 0; margin: 0.5rem 0 0; display: grid; gap: 2px; }
	.wday { display: flex; flex-wrap: wrap; gap: 0.3rem 0.5rem; align-items: center; padding: 0.45rem 0.5rem; min-height: 2.75rem; border: 1px solid var(--line); background: var(--panel); color: inherit; text-decoration: none; }
	.wday.now .wn { color: var(--accent-text); font-weight: 700; }
	.wday.picked { outline: 2px solid var(--accent); outline-offset: -2px; }
	.wn { flex-basis: 100%; font-size: 0.75rem; font-family: var(--font-mono); text-transform: uppercase; color: var(--muted); }
	.wbar { font-size: 0.85rem; padding: 0.1rem 0.4rem; border-radius: 2px; max-width: 100%; overflow-wrap: anywhere; }
	.wbar.work { background: var(--accent); color: var(--on-accent); }
	.wbar.work.shift { background: var(--hot); color: var(--on-hot); }
	.wbar.work.done, .wbar.task.done { opacity: 0.5; text-decoration: line-through; }
	.wbar.event { border-left: 2px solid var(--muted); }
	.wbar.task { border-left: 2px solid var(--accent); }
	.wbar.task.planned { border-left-style: dotted; }
	.wbar.task.repeat { opacity: 0.6; }
	.wbar.google { border-left: 2px dashed var(--muted); color: var(--muted); }
	.wempty { font-size: 0.8rem; color: var(--muted); }
	.grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-top: 0.5rem; }
	.wd { font-size: 0.75rem; color: var(--muted); text-align: center; padding: 0.2rem 0; font-family: var(--font-mono); text-transform: uppercase; }
	.day {
		display: flex; flex-direction: column; gap: 2px; min-height: 4.2rem; padding: 0.2rem; overflow: hidden;
		border: 1px solid var(--line); color: inherit; text-decoration: none; background: var(--panel);
	}
	.day.out { opacity: 0.45; }
	.day.now .n { color: var(--accent-text); font-weight: 700; }
	.day.picked { outline: 2px solid var(--accent); outline-offset: -2px; }
	.n { font-size: 0.75rem; }
	.bar { display: block; font-size: 0.75rem; line-height: 1.25; padding: 0 0.2rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-radius: 2px; }
	.bar.work { background: var(--accent); color: var(--on-accent); }
	.bar.work.shift { background: var(--hot); color: var(--on-hot); }
	.bar.work.done { opacity: 0.5; text-decoration: line-through; }
	.bar.event { border-left: 2px solid var(--muted); color: var(--text); }
	.bar.task { border-left: 2px solid var(--accent); color: var(--text); }
	.bar.task.planned { border-left-style: dotted; }
	.bar.task.repeat { opacity: 0.55; }
	.bar.task.done { text-decoration: line-through; opacity: 0.5; }
	.more { font-size: 0.75rem; color: var(--muted); }
	main :global(.fold.sub > .head h3) { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin: 0.8rem 0 0.2rem; }
	.tasks { list-style: none; padding: 0; margin: 0; }
	.tasks li { padding: 0.3rem 0; border-bottom: 1px dashed var(--line); }
	.tasks li.ghost { opacity: 0.6; }
	.tasks li.done .t { text-decoration: line-through; color: var(--muted); }
	.trow { display: flex; align-items: center; gap: 0.4rem; }
	.trow .t { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 0.92rem; }
	.trow small { color: var(--muted); font-size: 0.75rem; }
	.tickf { display: grid; }
	.tick { width: 1.3rem; height: 1.3rem; padding: 0; border-radius: 0; border: 2px solid var(--muted); background: none; color: var(--accent-text); font-weight: 700; cursor: pointer; }
	.pen { border: none; background: none; color: var(--muted); cursor: pointer; font-size: 0.95rem; padding: 0.2rem 0.4rem; border-radius: var(--radius); }
	.pen[aria-expanded='true'] { background: var(--line); }
	.task-form { display: flex; gap: 0.5rem; margin: 0.4rem 0; }
	.task-form input[name='title'] { flex: 1; min-width: 0; font: inherit; padding: 0.45rem 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); }
	.task-form button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.8rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.bar.google { border-left: 2px dashed var(--muted); color: var(--muted); }
	.events li.g { color: var(--muted); }
	a.tag { color: var(--muted); text-decoration: none; }
	.tag { font-size: 0.75rem; border: 1px solid var(--line); padding: 0 0.25rem; border-radius: 2px; }
	main > :global(.picked-day) { margin-top: 1rem; }
	main :global(.picked-day > .head h2) { margin: 0 0 0.4rem; font-size: 1.1rem; }
	.adds { display: flex; gap: 0.5rem; margin-bottom: 0.4rem; }
	.adds button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.8rem; border-radius: var(--radius); border: 1px solid var(--line); background: none; color: inherit; cursor: pointer; }
	.adds button[aria-expanded='true'] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.event-form { display: grid; gap: 0.5rem; margin: 0.4rem 0; }
	.event-form > button { justify-self: start; font: inherit; font-size: 0.85rem; padding: 0.35rem 0.8rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.events { list-style: none; padding: 0; margin: 0.4rem 0; }
	.events li { display: flex; gap: 0.5rem; align-items: center; padding: 0.3rem 0; border-bottom: 1px dashed var(--line); font-size: 0.9rem; }
	.events .when { color: var(--muted); font-variant-numeric: tabular-nums; }
	.events .t { flex: 1; }
	button.x { background: none; border: none; color: var(--danger); font-size: 1rem; cursor: pointer; }
	.small { font-size: 0.8rem; color: var(--muted); }
	@media (min-width: 700px) { .day { min-height: 5.5rem; } .bar { font-size: 0.75rem; } }
	/* On a phone the month shows dots, not cut-off words (batch I-0). The words are in the day list below.
	   Filled = work (amber for a shift), grey = event, outlined = task, dashed = Google. */
	@media (max-width: 600px) {
		.day { flex-direction: row; flex-wrap: wrap; align-content: flex-start; gap: 3px; }
		.n { flex-basis: 100%; }
		.bar { flex: none; width: 7px; height: 7px; padding: 0; font-size: 0; line-height: 0; border-radius: 0; box-sizing: border-box; }
		.bar.event { border: none; background: var(--muted); }
		.bar.task { border: 2px solid var(--accent); background: none; }
		.bar.task.planned { border-style: solid; }
		.bar.google { border: 1px dashed var(--muted); background: none; }
		.more { flex-basis: 100%; line-height: 1; }
		.more-word { display: none; }
	}
	@media (max-width: 600px) { .pen, button.x { min-width: 2rem; min-height: 2rem; } }
	@media (min-width: 900px) { .day { min-height: 7rem; padding: 0.3rem; } .bar { font-size: 0.75rem; padding: 0.05rem 0.25rem; } }
</style>
