<script lang="ts">
	// Calendar tab (batch C part 1): plan the month. Each day shows its work blocks and
	// events as small bars; tap a day to see it underneath and add work or an event there.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import WorkBlock from '#lib/components/WorkBlock.svelte';
	import WorkForm from '#lib/components/WorkForm.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import { addDays, WEEKDAYS } from '#lib/recurrence.ts';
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
	const query = $derived(`m=${data.month}&d=${data.picked}&`);
	const act = (name: string) => `?${query}/${name}`;
	const hm = (t: string | null) => (t ? t.slice(0, 5).replace(/^0/, '').replace(':00', '') : '');
	const blocksOn = (d: string) => data.blocks.filter((b) => b.day === d);
	const eventsOn = (d: string) => data.events.filter((e) => e.day === d);
	const googleOn = (d: string) => data.google.filter((e) => e.day === d);

	let adding = $state<'' | 'work' | 'event'>('');
	const quiet: SubmitFunction = () => async ({ update }) => update({ reset: false });
	const closeOnSave: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: result.type === 'success' });
		if (result.type === 'success') adding = '';
	};
</script>

<main>
	<div class="head">
		<h1>Calendar</h1>
		<nav class="months" aria-label="Month">
			<a href="?m={data.prev}" aria-label="Previous month">‹</a>
			<span>{monthName}</span>
			<a href="?m={data.next}" aria-label="Next month">›</a>
			<a class="today" href="/calendar">Today</a>
		</nav>
	</div>
	<Notice {form} base="?{query}" />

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
				aria-label="{shortDate(d)}: {blocksOn(d).length} work, {eventsOn(d).length} events"
			>
				<span class="n">{Number(d.slice(8))}</span>
				{#each blocksOn(d) as b (b.id)}
					<span class="bar work {b.kind}" class:done={!!b.done_at}>{b.title} {b.starts ? `${hm(b.starts)}–${hm(b.ends)}` : ''}</span>
				{/each}
				{#each eventsOn(d) as e (e.id)}
					<span class="bar event">{hm(e.starts)} {e.title}</span>
				{/each}
				{#each googleOn(d) as e (e.id)}
					<span class="bar google">G {e.starts ? hm(e.starts) : ''} {e.title}</span>
				{/each}
			</a>
		{/each}
	</div>

	<section class="picked-day">
		<h2>{shortDate(data.picked)}</h2>
		<div class="adds">
			<button type="button" aria-expanded={adding === 'work'} onclick={() => (adding = adding === 'work' ? '' : 'work')}>+ Work</button>
			<button type="button" aria-expanded={adding === 'event'} onclick={() => (adding = adding === 'event' ? '' : 'event')}>+ Event</button>
		</div>
		{#if adding === 'work'}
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
					<li>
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
		{#if googleOn(data.picked).length}
			<ul class="events">
				{#each googleOn(data.picked) as e (e.id)}
					<li class="g"><span class="when">{e.starts ? `${e.starts.slice(0, 5)}–${e.ends?.slice(0, 5)}` : 'all day'}</span><span class="t">{e.title}</span><span class="tag" title="From Google Calendar (read-only here)">G</span></li>
				{/each}
			</ul>
		{/if}
		{#if !blocksOn(data.picked).length && !eventsOn(data.picked).length && !googleOn(data.picked).length}
			<p class="small">Nothing on this day yet.</p>
		{/if}
		<p class="small">{data.google.length ? 'G = from Google Calendar (read-only here; change it in Google).' : 'Google Calendar: connect a test account in Settings → Connected accounts.'}</p>
	</section>
</main>

<style>
	main { max-width: 60rem; margin: 0 auto; padding: 0 0.75rem; }
	.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.5rem; }
	.months { display: flex; align-items: center; gap: 0.6rem; font-size: 0.95rem; }
	.months a { color: var(--muted); text-decoration: none; font-size: 1.2rem; padding: 0 0.3rem; }
	.months a.today { font-size: 0.75rem; font-family: var(--font-mono); text-transform: uppercase; letter-spacing: 0.06em; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.2rem 0.5rem; }
	.grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-top: 0.5rem; }
	.wd { font-size: 0.7rem; color: var(--muted); text-align: center; padding: 0.2rem 0; font-family: var(--font-mono); text-transform: uppercase; }
	.day {
		display: flex; flex-direction: column; gap: 2px; min-height: 4.2rem; padding: 0.2rem; overflow: hidden;
		border: 1px solid var(--line); color: inherit; text-decoration: none; background: var(--panel);
	}
	.day.out { opacity: 0.45; }
	.day.now .n { color: var(--accent-text); font-weight: 700; }
	.day.picked { outline: 2px solid var(--accent); outline-offset: -2px; }
	.n { font-size: 0.75rem; }
	.bar { display: block; font-size: 0.62rem; line-height: 1.25; padding: 0 0.2rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-radius: 2px; }
	.bar.work { background: var(--accent); color: var(--on-accent); }
	.bar.work.shift { background: var(--hot); color: var(--on-hot); }
	.bar.work.done { opacity: 0.5; text-decoration: line-through; }
	.bar.event { border-left: 2px solid var(--muted); color: var(--text); }
	.bar.google { border-left: 2px dashed var(--muted); color: var(--muted); }
	.events li.g { color: var(--muted); }
	.tag { font-size: 0.65rem; border: 1px solid var(--line); padding: 0 0.25rem; border-radius: 2px; }
	.picked-day { margin-top: 1rem; }
	h2 { margin: 0 0 0.4rem; font-size: 1.1rem; }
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
	@media (min-width: 700px) { .day { min-height: 5.5rem; } .bar { font-size: 0.7rem; } }
</style>
