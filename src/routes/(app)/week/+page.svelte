<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch O-3: the week board (Plan stage). Four columns; you pull tasks across by button.
	// Batch Z-2 (24 Dec 2026): four numbers on top, tight two-line cards with the rank's edge and
	// arrows that move a card one column, a column switch with counts on a phone, and one next
	// step at the end. Every move is the same action as before.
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
	import Tile from '#lib/components/Tile.svelte';
	import Seg from '#lib/components/Seg.svelte';
	import NextStep from '#lib/components/NextStep.svelte';
	import RankEdge from '#lib/components/RankEdge.svelte';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();

	type Card = { id: string; title: string; category_id: string | null; rank: string | null; due_date: string | null; planned_for: string | null; estimate: { minutes: number; label: string; source: string } };
	const catName = (id: string | null) => data.categories.find((c) => c.id === id)?.name ?? '';
	// Phones show one column at a time.
	// Batch P-1: the Scheduled tab (the calendar) links back to a column with ?col=.
	const asked = page.url.searchParams.get('col');
	let col = $state<'backlog' | 'week' | 'today' | 'done'>(asked === 'backlog' || asked === 'today' || asked === 'done' ? asked : 'week');
	const COLS = ['backlog', 'week', 'today', 'done'] as const;
	const tabs = $derived([
		{ value: 'backlog', label: 'Backlog', count: data.backlog.length },
		{ value: 'week', label: 'This week', count: data.thisWeek.length },
		{ value: 'today', label: 'Today', count: data.onToday.length },
		{ value: 'done', label: 'Done', count: data.done.length }
	]);

	// The four numbers. The hours are an estimate and say so.
	const hours = $derived(data.hours);
	const todayMinutes = $derived(data.onToday.reduce((n, t) => n + t.estimate.minutes, 0));
	const todayGuessed = $derived(data.onToday.filter((t) => t.estimate.source === 'default').length);
	const weekTotal = $derived(data.done.length + data.thisWeek.length + data.onToday.length);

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

<svelte:head><title>Week board · Around the Sun</title></svelte:head>

<!-- A move is one column left or right: an arrow, with its words for a tooltip and a screen reader.
     (A card left from last week has two choices that aren't a direction, so those are written out.) -->
{#snippet move(action: string, id: string, label: string, primary = false, arrow: '' | 'left' | 'right' = '')}
	<form method="POST" action="?/{action}" use:enhance={keepForm}>
		<input type="hidden" name="id" value={id} />
		{#if arrow}
			<button class="arrow" class:lead={primary} title={label} aria-label={label}><Icon name={arrow} size={15} /></button>
		{:else}
			<button class="sm" class:lead={primary}>{label}</button>
		{/if}
	</form>
{/snippet}

{#snippet card(t: Card, where: 'backlog' | 'leftover' | 'week' | 'today')}
	<li class="card" data-hit={t.id} class:dragging={dragging?.id === t.id} draggable="true"
		ondragstart={(e) => { dragging = { id: t.id, from: where }; e.dataTransfer?.setData('text/plain', t.title); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}
		ondragend={() => (dragging = over = null)}>
		<RankEdge rank={t.rank} />
		{#if where === 'today' || where === 'week'}
			<form method="POST" action="?/tick" class="tick" use:enhance={keepForm}>
				<input type="hidden" name="id" value={t.id} />
				<Mark on={false} label="Tick done: {t.title}" />
			</form>
		{/if}
		<div class="text">
			<span class="title">{t.title}</span>
			<span class="meta">
				{#if catName(t.category_id)}<span>{catName(t.category_id)}</span>{/if}
				<span title={t.estimate.label}>{hoursText(t.estimate.minutes)}</span>
				{#if t.due_date}<span>due {shortDate(t.due_date)}</span>{/if}
				{#if where === 'week' && t.planned_for}<span>on {shortDate(t.planned_for)}</span>{/if}
			</span>
		</div>
		<div class="moves">
			{#if where === 'backlog'}
				{@render move('weekPick', t.id, 'This week →', true, 'right')}
			{:else if where === 'leftover'}
				{@render move('weekPick', t.id, 'Keep this week', true)}
				{@render move('weekDrop', t.id, 'Backlog')}
			{:else if where === 'week'}
				{@render move('weekDrop', t.id, '← Backlog', false, 'left')}
				{@render move('weekToday', t.id, 'Today →', true, 'right')}
			{:else}
				{@render move('weekNotToday', t.id, '← Not today', false, 'left')}
			{/if}
		</div>
	</li>
{/snippet}

<GoogleSync due={data.googleDue} />
<main class="page">
	<PageHead title="Week board" sub="{shortDate(data.week)} to {shortDate(data.weekEnd)}" inline>
		{#snippet actions()}<a class="ui-btn wide-only" href="/review">Weekly review</a>{/snippet}
	</PageHead>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<!-- Four numbers. Hours picked against the free hours left this week (an estimate, and it
	     says how it is worked out), what is still to sort, today's load, and the week so far. -->
	<div class="tiles">
		<Tile
			wide
			label="Picked for the week"
			value={hoursText(hours.pickedMinutes)}
			unit="of {hoursText(hours.freeMinutes)} free, today to Sunday"
			bar={hours.freeMinutes ? (hours.pickedMinutes / hours.freeMinutes) * 100 : 100}
			low={hours.level !== 'room'}
			note="{hours.level === 'over' ? 'That’s more than fits. Send something back. ' : hours.level === 'tight' ? 'Nearly full. ' : ''}Estimate: awake hours minus {data.habitMinutes ? `fixed events, work and habits (${hoursText(data.habitMinutes)} of habits from today to Sunday).` : 'fixed events, work and habits.'}{hours.guessed ? ` ${hours.guessed} task${hours.guessed === 1 ? ' has' : 's have'} no time set (counted at 30 min).` : ''}"
		/>
		<Tile label="To sort" value={String(data.toSortAll)} unit={data.toSortAll ? 'new' : ''} note={data.toSortAll ? 'Sort them →' : 'All sorted'} href="/capture" />
		<Tile label="On today" value={String(data.onToday.length)} unit={data.onToday.length ? `about ${hoursText(todayMinutes)}` : ''} note={!data.onToday.length ? 'Nothing on today yet' : todayGuessed ? `${todayGuessed} with no time set · estimate` : 'An estimate'} href="/today" />
		<Tile label="Done this week" value="{data.done.length} of {weekTotal}" blocks={weekTotal ? { on: data.done.length, of: weekTotal } : null} note={data.done.length ? 'They light up in Done' : 'Nothing finished yet'} />
	</div>

	{#if data.leftover.length}
		<section class="leftover" aria-label="Left from last week">
			<h2>Left from last week · {data.leftover.length}</h2>
			<p class="small">These didn't get done. Nothing rolls over unless you say so.</p>
			<ul>{#each data.leftover as t (t.id)}{@render card(t, 'leftover')}{/each}</ul>
		</section>
	{/if}

	<!-- A phone shows one column at a time: this picks which, with how many are in each. -->
	<div class="tabs"><Seg wide label="Which column" options={tabs} current={col} onpick={(v) => (col = v as typeof col)} /></div>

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
					<li class="card lit-card" data-hit={t.id}><span class="mark on" aria-hidden="true"></span><div class="text"><span class="title">{t.title}</span></div></li>
				{/each}
			</ul>
		</section>
	</div>

	<NextStep title="Plan today" note={data.onToday.length ? `put the ${data.onToday.length} on today in order around your day` : 'pull today’s tasks across, then put them in order'} href="/plan" />
</main>

<style>
	.small { font-size: var(--t-small); color: var(--muted); margin: 0.25rem 0; }
	h2 { display: flex; gap: 0.5rem; align-items: baseline; margin: 0 0 0.45rem; font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
	.n { color: var(--text); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }

	.tiles { display: grid; grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)); gap: var(--gap-3); margin: var(--gap-3) 0; }
	/* The hours' note is a full sentence (how the estimate is worked out), so it wraps and stays on a phone. */
	.tiles :global(.tile.wide .note) { display: block; white-space: normal; }
	.tiles :global(.tile.wide .unit) { display: inline; white-space: normal; }

	.leftover { border: 1px solid var(--hot); border-radius: var(--radius); padding: 0.6rem 0.9rem; margin-bottom: var(--gap-3); background: var(--panel); }
	.leftover ul { grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); }

	.tabs { display: none; margin-bottom: var(--gap-3); }

	.board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--gap-3); align-items: start; }
	.col { min-width: 0; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.55rem 0.6rem 0.6rem; background: var(--panel); }
	.col.today { border-color: var(--accent); }

	/* A card: the rank's edge, the tick where it applies, the name over its facts, the arrows. */
	.card { position: relative; display: flex; align-items: center; gap: 0.5rem; min-width: 0; padding: 0.3rem 0.3rem 0.3rem 0.7rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel-2); }
	.tick { flex: none; display: grid; }
	.text { flex: 1; min-width: 0; display: grid; }
	.title { min-width: 0; overflow-wrap: anywhere; font-size: var(--t-body); font-weight: 600; }
	.meta { display: flex; flex-wrap: wrap; gap: 0 0.5rem; font-size: var(--t-small); color: var(--muted); }
	.moves { flex: none; display: flex; gap: 0.15rem; }
	.moves .arrow { display: grid; place-items: center; width: var(--ctl-sm); min-height: var(--ctl-sm); padding: 0; border-color: transparent; background: none; color: var(--muted); }
	.moves .arrow.lead { border-color: var(--line); color: var(--accent-text); }
	.moves button:hover { border-color: var(--accent); color: var(--accent-text); }
	.leftover .card { flex-wrap: wrap; }
	.lit-card { padding-left: 0.5rem; }
	.lit-card .title { color: var(--muted); font-weight: 500; }
	.card[draggable='true'] { cursor: grab; }
	.card.dragging { opacity: 0.5; }
	.col.over { border-color: var(--accent); box-shadow: 0 0 var(--lit) var(--accent); }

	@media (max-width: 899px) {
		.tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--gap-2); }
		.tiles :global(.tile.wide) { grid-column: 1 / -1; }
		.tabs { display: block; }
		.pc-only { display: none; }
		.board { grid-template-columns: 1fr; }
		.board .col { display: none; }
		.board[data-col='backlog'] .backlog, .board[data-col='week'] .week, .board[data-col='today'] .today, .board[data-col='done'] .done { display: block; }
	}
	@media (pointer: coarse) {
		.moves .arrow { width: var(--ctl); min-height: var(--ctl); }
	}
	/* A phone: the hours on top, then straight to the columns (the switch carries the counts; the
	   weekly review is one tap away under Review). */
	@media (max-width: 599px) {
		.tiles :global(.tile:not(.wide)) { display: none; }
		.wide-only { display: none; }
	}
</style>
