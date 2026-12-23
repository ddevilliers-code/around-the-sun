<script lang="ts">
	// Batch O-3: the week board (Plan stage). Four columns; you pull tasks across by button.
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { keepForm } from '#lib/forms.ts';
	import { onReveal } from '#lib/show-hit.ts';
	import { shortDate } from '#lib/days.ts';
	import { hoursText } from '#lib/week-board.ts';
	import Mark from '#lib/components/Mark.svelte';
	import GoogleSync from '#lib/components/GoogleSync.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';

	let { data, form } = $props();

	type Card = { id: string; title: string; category_id: string | null; due_date: string | null; planned_for: string | null; estimate: { minutes: number; label: string } };
	const catName = (id: string | null) => data.categories.find((c) => c.id === id)?.name ?? '';
	// Phones show one column at a time.
	// Batch P-1: the Scheduled tab (the calendar) links back to a column with ?col=.
	const asked = page.url.searchParams.get('col');
	let col = $state<'backlog' | 'week' | 'today' | 'done'>(asked === 'backlog' || asked === 'today' || asked === 'done' ? asked : 'week');
	const COLS = ['backlog', 'week', 'today', 'done'] as const;
	const tabs = $derived([
		{ id: 'backlog', label: 'Backlog', n: data.backlog.length },
		{ id: 'week', label: 'This week', n: data.thisWeek.length },
		{ id: 'today', label: 'Today', n: data.onToday.length },
		{ id: 'done', label: 'Done', n: data.done.length }
	] as const);

	// Batch Q-1: on a PC a card can be dragged to another column. A drop sends the same
	// action as that card's button, so dragging can do nothing the buttons can't. Done isn't a
	// place to drop: finishing a task stays a deliberate tick.
	type Place = 'backlog' | 'leftover' | 'week' | 'today';
	let dragging = $state<{ id: string; from: Place } | null>(null);
	let over = $state<Place | null>(null);
	let dropForm = $state<HTMLFormElement>();
	let dropId = $state('');
	const dropAction = (from: Place, to: Place) =>
		to === from || to === 'leftover' ? null : to === 'backlog' ? 'weekDrop' : to === 'today' ? 'weekToday' : from === 'today' ? 'weekNotToday' : 'weekPick';
	const canDrop = (to: Place) => !!dragging && !!dropAction(dragging.from, to);
	function dragOver(e: DragEvent, to: Place) {
		if (!canDrop(to)) return;
		e.preventDefault();
		over = to;
	}
	async function drop(e: DragEvent, to: Place) {
		const d = dragging;
		dragging = over = null;
		const action = d && dropAction(d.from, to);
		if (!d || !action || !dropForm) return;
		e.preventDefault();
		dropId = d.id;
		dropForm.action = `?/${action}`;
		await tick();
		dropForm.requestSubmit();
	}
</script>

<svelte:head><title>This week · Around the Sun</title></svelte:head>

{#snippet move(action: string, id: string, label: string, primary = false)}
	<form method="POST" action="?/{action}" use:enhance={keepForm}>
		<input type="hidden" name="id" value={id} />
		<button class:primary>{label}</button>
	</form>
{/snippet}

{#snippet card(t: Card, where: 'backlog' | 'leftover' | 'week' | 'today')}
	<li class="card" data-hit={t.id} class:dragging={dragging?.id === t.id} draggable="true"
		ondragstart={(e) => { dragging = { id: t.id, from: where }; e.dataTransfer?.setData('text/plain', t.title); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}
		ondragend={() => (dragging = over = null)}>
		<div class="top">
			{#if where === 'today' || where === 'week'}
				<form method="POST" action="?/tick" use:enhance={keepForm}>
					<input type="hidden" name="id" value={t.id} />
					<Mark on={false} label="Tick done: {t.title}" />
				</form>
			{/if}
			<span class="title">{t.title}</span>
		</div>
		<p class="meta">
			{#if catName(t.category_id)}<span>{catName(t.category_id)}</span>{/if}
			<span title={t.estimate.label}>{hoursText(t.estimate.minutes)}</span>
			{#if t.due_date}<span>due {shortDate(t.due_date)}</span>{/if}
			{#if where === 'week' && t.planned_for}<span>on {shortDate(t.planned_for)}</span>{/if}
		</p>
		<div class="moves">
			{#if where === 'backlog'}
				{@render move('weekPick', t.id, 'This week →', true)}
			{:else if where === 'leftover'}
				{@render move('weekPick', t.id, 'Keep this week', true)}
				{@render move('weekDrop', t.id, 'Backlog')}
			{:else if where === 'week'}
				{@render move('weekDrop', t.id, '← Backlog')}
				{@render move('weekToday', t.id, 'Today →', true)}
			{:else}
				{@render move('weekNotToday', t.id, '← Not today')}
			{/if}
		</div>
	</li>
{/snippet}

<GoogleSync due={data.googleDue} />
<main>
	<div class="head">
		<h1>This week</h1>
		<span class="links"><a href="/calendar" class="pc-only">Scheduled</a><a href="/plan">All tasks</a><a href="/plan">Plan a day</a><a href="/review">Weekly review</a></span>
	</div>
	<p class="range">{shortDate(data.week)} to {shortDate(data.weekEnd)}</p>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<!-- Hours picked against free hours left this week. -->
	<div class="hours" class:tight={data.hours.level === 'tight'} class:over={data.hours.level === 'over'}>
		<p><strong>{hoursText(data.hours.pickedMinutes)}</strong> picked of <strong>{hoursText(data.hours.freeMinutes)}</strong> free from today to Sunday.
			{#if data.hours.level === 'over'}That's more than fits. Send something back.{:else if data.hours.level === 'tight'}Nearly full.{/if}</p>
		<div class="meter" role="img" aria-label="{hoursText(data.hours.pickedMinutes)} picked of {hoursText(data.hours.freeMinutes)} free">
			<span style:width="{Math.min(100, data.hours.freeMinutes ? Math.round((data.hours.pickedMinutes / data.hours.freeMinutes) * 100) : 100)}%"></span>
		</div>
		<p class="small">Estimate: awake hours minus {#if data.habitMinutes}fixed events, work and habits ({hoursText(data.habitMinutes)} of habits from today to Sunday).{:else}fixed events, work and habits.{/if} {#if data.hours.guessed}{data.hours.guessed} task{data.hours.guessed === 1 ? ' has' : 's have'} no time set (counted at 30 min).{/if}</p>
	</div>

	{#if data.leftover.length}
		<section class="leftover" aria-label="Left from last week">
			<h2>Left from last week · {data.leftover.length}</h2>
			<p class="small">These didn't get done. Nothing rolls over unless you say so.</p>
			<ul>{#each data.leftover as t (t.id)}{@render card(t, 'leftover')}{/each}</ul>
		</section>
	{/if}

	<div class="tabs" role="group" aria-label="Which column">
		{#each tabs as t (t.id)}
			<button type="button" class:on={col === t.id} aria-pressed={col === t.id} onclick={() => (col = t.id)}>{t.label} · {t.n}</button>
		{/each}
		<!-- Batch P-1: the fifth tab is the calendar. -->
		<a href="/calendar">Scheduled</a>
	</div>

	<form method="POST" bind:this={dropForm} use:enhance={keepForm} hidden>
		<input type="hidden" name="id" value={dropId} />
	</form>
	<p class="small pc-only">On a PC you can also drag a card to another column.</p>

	<!-- Batch Y-1: a search result in another column (a phone shows one at a time) brings that column up. -->
	<div class="board" data-col={col} use:onReveal={(el) => { const c = COLS.find((k) => el.closest(`.col.${k}`)); if (c) col = c; }}>
		<section class="col backlog" class:over={over === 'backlog'} ondragover={(e) => dragOver(e, 'backlog')} ondragleave={() => (over = null)} ondrop={(e) => drop(e, 'backlog')} aria-label="Backlog">
			<h2>Backlog <span class="n">{data.backlog.length}</span></h2>
			{#if data.toSort}<p class="small"><a href="/capture">{data.toSort} still to sort</a> before {data.toSort === 1 ? 'it' : 'they'} can be picked.</p>{/if}
			{#if !data.backlog.length}<p class="small">Nothing waiting. Add things in <a href="/capture">Capture</a>.</p>{/if}
			<ul>{#each data.backlog as t (t.id)}{@render card(t, 'backlog')}{/each}</ul>
		</section>
		<section class="col week" class:over={over === 'week'} ondragover={(e) => dragOver(e, 'week')} ondragleave={() => (over = null)} ondrop={(e) => drop(e, 'week')} aria-label="This week">
			<h2>This week <span class="n">{data.thisWeek.length}</span></h2>
			{#if !data.thisWeek.length}<p class="small">Pull in what you'll do this week from the Backlog.</p>{/if}
			<ul>{#each data.thisWeek as t (t.id)}{@render card(t, 'week')}{/each}</ul>
		</section>
		<section class="col today" class:over={over === 'today'} ondragover={(e) => dragOver(e, 'today')} ondragleave={() => (over = null)} ondrop={(e) => drop(e, 'today')} aria-label="Today">
			<h2>Today <span class="n">{data.onToday.length}</span></h2>
			{#if !data.onToday.length}<p class="small">Nothing on today yet.</p>{/if}
			<ul>{#each data.onToday as t (t.id)}{@render card(t, 'today')}{/each}</ul>
		</section>
		<section class="col done" aria-label="Done">
			<h2>Done <span class="n">{data.done.length}</span></h2>
			{#if !data.done.length}<p class="small">Things you finish this week light up here.</p>{/if}
			<ul>
				{#each data.done as t (t.id)}
					<li class="card lit-card" data-hit={t.id}><div class="top"><span class="mark on" aria-hidden="true"></span><span class="title">{t.title}</span></div></li>
				{/each}
			</ul>
		</section>
	</div>
</main>

<style>
	main { max-width: 78rem; margin: 0 auto; padding: 0 1.25rem; }
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
	.links { display: flex; gap: 1rem; font-size: 0.8rem; }
	.range { margin: 0 0 0.75rem; color: var(--muted); font-size: 0.85rem; }
	.small { font-size: 0.8rem; color: var(--muted); margin: 0.25rem 0; }
	h2 { font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); margin: 0 0 0.5rem; display: flex; gap: 0.5rem; align-items: baseline; }
	.n { font-family: var(--font-mono); color: var(--text); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }

	.hours { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem 0.9rem; margin-bottom: 1rem; background: var(--panel); }
	.hours p { margin: 0 0 0.4rem; font-size: 0.9rem; }
	.hours.tight, .hours.over { border-color: var(--hot); }
	.meter { height: 6px; background: var(--line); border-radius: var(--radius); overflow: hidden; margin-bottom: 0.4rem; }
	.meter span { display: block; height: 100%; background: var(--accent); box-shadow: 0 0 var(--lit) var(--accent); }
	.hours.tight .meter span, .hours.over .meter span { background: var(--hot); box-shadow: 0 0 var(--lit) var(--hot); }

	.leftover { border: 1px solid var(--hot); border-radius: var(--radius); padding: 0.7rem 0.9rem; margin-bottom: 1rem; }
	.leftover ul { grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); }

	.tabs { display: none; gap: 0.3rem; margin-bottom: 0.75rem; }
	.tabs button { flex: 1 1 0; min-width: 0; min-height: 2.6rem; padding: 0 0.2rem; font: inherit; font-size: 0.75rem; cursor: pointer; color: var(--muted); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	.tabs a { flex: 1 1 0; min-width: 0; min-height: 2.6rem; padding: 0 0.2rem; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; text-decoration: none; color: var(--muted); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	.tabs button.on { color: var(--on-accent); background: var(--accent); border-color: var(--accent); font-weight: 700; }

	.board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; align-items: start; }
	.col { min-width: 0; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem; background: color-mix(in srgb, var(--panel) 50%, transparent); }
	.col.today { border-color: var(--accent); }

	.card { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.55rem 0.6rem; background: var(--panel); display: grid; gap: 0.35rem; }
	.top { display: flex; align-items: flex-start; gap: 0.5rem; }
	.title { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 0.92rem; }
	.meta { margin: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 0.6rem; font-size: 0.75rem; color: var(--muted); }
	.moves { display: flex; gap: 0.4rem; justify-content: space-between; flex-wrap: wrap; }
	.moves button { min-height: 2.25rem; padding: 0 0.6rem; font: inherit; font-size: 0.78rem; cursor: pointer; color: var(--text); background: none; border: 1px solid var(--line); border-radius: var(--radius); }
	.moves button.primary { border-color: var(--accent); color: var(--accent-text); font-weight: 600; }
	.moves button:hover { border-color: var(--accent); }
	.lit-card .title { color: var(--muted); }
	.card[draggable='true'] { cursor: grab; }
	.card.dragging { opacity: 0.5; }
	.col.over { border-color: var(--accent); box-shadow: 0 0 var(--lit) var(--accent); }

	@media (max-width: 899px) {
		.tabs { display: flex; }
		.pc-only { display: none; }
		.board { grid-template-columns: 1fr; }
		.board .col { display: none; }
		.board[data-col='backlog'] .backlog, .board[data-col='week'] .week, .board[data-col='today'] .today, .board[data-col='done'] .done { display: block; }
	}
</style>
