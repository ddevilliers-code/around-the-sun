<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { crossfade } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import Notice from '#lib/components/Notice.svelte';
	import SortChips from '#lib/components/SortChips.svelte';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import EventForm from '#lib/components/EventForm.svelte';
	import { shortDate } from '#lib/days.ts';
	import { compareDump, rankLabel } from '#lib/ranking.ts';
	import { duration, hhmm, DEFAULT_TASK_MINUTES } from '#lib/load-check.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Items slide between the columns: the same item "flies" from one list to the other.
	const [send, receive] = crossfade({ duration: 350 });

	// Instant moves while saving: id → where it's going.
	let moving = $state<Record<string, 'day' | 'dump'>>({});
	// Instant crowns while saving.
	let crowning = $state<Record<string, 'frog' | 'little'>>({});

	type T = (typeof data.dump)[number];
	// The frog first, then the little frog, then the rest.
	const crownOrder = (t: T) => (isFrog(t) ? 0 : isLittle(t) ? 1 : 2);
	const dayList = $derived<T[]>(
		[...data.dayTasks.filter((t) => moving[t.id] !== 'dump'), ...data.dump.filter((t) => moving[t.id] === 'day')].sort(
			(a, b) => crownOrder(a) - crownOrder(b)
		)
	);
	const dumpList = $derived<T[]>(
		[...data.dump.filter((t) => moving[t.id] !== 'day'), ...data.dayTasks.filter((t) => moving[t.id] === 'dump')].sort(
			compareDump
		)
	);

	const isFrog = (t: T) => (crowning[t.id] ? crowning[t.id] === 'frog' : t.is_frog && !Object.values(crowning).includes('frog'));
	const isLittle = (t: T) =>
		crowning[t.id] ? crowning[t.id] === 'little' : t.is_little_frog && !Object.values(crowning).includes('little');

	const move = (id: string, to: 'day' | 'dump'): SubmitFunction => () => {
		moving[id] = to;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				delete moving[id];
			}
		};
	};
	const crown = (id: string, kind: 'frog' | 'little'): SubmitFunction => () => {
		crowning[id] = kind;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				delete crowning[id];
			}
		};
	};
	// Every button keeps the day you're looking at (so Tomorrow stays Tomorrow after saving).
	const act = (name: string) => `?${data.which === 'tomorrow' ? 'day=tomorrow&' : ''}/${name}`;
	// Unsorted items: which one has its quick questions open, and which are on their way across.
	let asking = $state<string | null>(null);
	let sortedAway = $state<Record<string, true>>({});
	const sortAndMove = (id: string): SubmitFunction => () => {
		sortedAway[id] = true;
		asking = null;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				delete sortedAway[id];
			}
		};
	};
	const quiet: SubmitFunction = () => async ({ update }) => update({ reset: false });
	// The "change hours" and "add event" boxes close after a successful save.
	let awakeOpen = $state(false);
	let eventOpen = $state(false);
	const closeOnSave = (close: () => void): SubmitFunction => () => async ({ result, update }) => {
		await update({ reset: result.type === 'success' });
		if (result.type === 'success') close();
	};

	const time = (t: T) => t.estimate.label + (t.worked ? ` · worked ${t.worked} min` : '');
	const timerForm = timerSubmit();
	const levelLabel = { room: 'Room to breathe', big: 'Big day', over: 'Overloaded' } as const;
	const pct = $derived(data.check.free > 0 ? Math.min(100, Math.round((data.check.planned / data.check.free) * 100)) : 100);
</script>

<main>
	<div class="head">
		<h1>Plan</h1>
		<span class="links"><a class="review" href="/plan/review">Nightly review</a><a class="review" href="/review">Weekly review</a></span>
	</div>
	<Notice {form} base={data.which === 'tomorrow' ? '?day=tomorrow&' : '?'} />

	<nav class="switch" aria-label="Which day">
		<a href="/plan" aria-current={data.which === 'today' ? 'page' : undefined}>Today · {shortDate(data.today)}</a>
		<a href="/plan?day=tomorrow" aria-current={data.which === 'tomorrow' ? 'page' : undefined}>Tomorrow · {shortDate(data.tomorrow)}</a>
	</nav>

	<div class="columns">
		<!-- LEFT: the day -->
		<section class="day" aria-label="The day">
			<details class="awake" bind:open={awakeOpen}>
				<summary>Awake {data.info.wake}–{data.info.sleep}{data.info.changed ? ' (changed)' : ''} · change</summary>
				<form method="POST" action={act('awake')} use:enhance={closeOnSave(() => (awakeOpen = false))} class="mini">
					<input type="hidden" name="day" value={data.day} />
					<label>Up <input type="time" name="wake" value={data.info.wake} required /></label>
					<label>Bed <input type="time" name="sleep" value={data.info.sleep} required /></label>
					<label class="check"><input type="checkbox" name="usual" /> Make this my usual</label>
					<button>Save</button>
					{#if data.info.changed}
						<button formaction={act('awakeReset')} class="plain">Back to usual ({data.info.usualWake}–{data.info.usualSleep})</button>
					{/if}
				</form>
			</details>

			{#if data.events.length}
				<ul class="events">
					{#each data.events as e (e.id)}
						<li>
							<span class="when">{hhmm(e.starts)}–{hhmm(e.ends)}</span>
							<span class="title">{e.title}</span>
							<form method="POST" action={act('removeEvent')} use:enhance={quiet}>
								<input type="hidden" name="id" value={e.id} />
								<button class="x" aria-label="Delete event: {e.title}">×</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			<details class="add-event" bind:open={eventOpen}>
				<summary>+ Add event</summary>
				<form method="POST" action={act('addEvent')} use:enhance={closeOnSave(() => (eventOpen = false))} class="mini">
					<EventForm categories={data.categories} day={data.day} />
					<button>Add event</button>
				</form>
			</details>

			<ul class="tasks">
				{#each dayList as t (t.id)}
					<li in:receive={{ key: t.id }} out:send={{ key: t.id }} animate:flip={{ duration: 250 }} class:frog={isFrog(t)} class:little={isLittle(t)}>
						<div class="title">{isFrog(t) ? '🐸 ' : isLittle(t) ? '🐸 little · ' : ''}{t.title}</div>
						<div class="meta">{time(t)}</div>
						<div class="btns">
							<form method="POST" action={page.data.timer?.task_id === t.id ? '/timer?/stop' : '/timer?/start'} use:enhance={timerForm}>
								<input type="hidden" name="task" value={t.id} />
								<button class="plain" aria-label="{page.data.timer?.task_id === t.id ? 'Stop timing' : 'Time'}: {t.title}">{page.data.timer?.task_id === t.id ? '■ Stop' : '⏱'}</button>
							</form>
							{#if !isFrog(t)}
								<form method="POST" action={act('frog')} use:enhance={crown(t.id, 'frog')}>
									<input type="hidden" name="id" value={t.id} /><button class="plain" title="Make frog" aria-label="Make frog: {t.title}">🐸</button>
								</form>
							{/if}
							{#if !isLittle(t)}
								<form method="POST" action={act('littleFrog')} use:enhance={crown(t.id, 'little')}>
									<input type="hidden" name="id" value={t.id} /><button class="plain small-frog" title="Make little frog" aria-label="Make little frog: {t.title}">½🐸</button>
								</form>
							{/if}
							<form method="POST" action={act('offToday')} use:enhance={move(t.id, 'dump')}>
								<input type="hidden" name="id" value={t.id} />
								<button class="arrow" aria-label="Back to the Dump: {t.title}" title="Back to the Dump">→</button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
			{#if dayList.length === 0}
				<p class="small">Nothing planned yet. Use ← on the Dump to bump things across.</p>
			{/if}
			{#if data.doneCount}<p class="small">{data.doneCount} done already.</p>{/if}

			<div class="load {data.check.level}">
				<strong>{levelLabel[data.check.level]}</strong>
				<div class="bar"><span style="width: {pct}%"></span><i style="left: 80%"></i></div>
				<p>
					{duration(data.check.planned)} planned of {duration(data.check.free)} free
					(plan to {duration(data.check.capacity)}).
				</p>
				{#if data.check.level !== 'room'}<p>{data.check.message}</p>{/if}
				{#if data.check.estimated}
					<p class="estimate">
						{data.check.estimated}
						{data.check.estimated === 1 ? 'task has' : 'tasks have'} no time set, counted as {DEFAULT_TASK_MINUTES} min each (estimate).
					</p>
				{/if}
				{#if data.habitCount}<p class="small">Includes {data.habitCount} habit{data.habitCount === 1 ? '' : 's'} due.</p>{/if}
			</div>

			{#if data.which === 'tomorrow'}
				{#if data.info.confirmedAt}
					<p class="confirmed">✓ Tomorrow is planned.</p>
				{:else}
					<form method="POST" action={act('confirmDay')} use:enhance={quiet}>
						<input type="hidden" name="day" value={data.day} />
						<button class="confirm">Confirm tomorrow</button>
					</form>
				{/if}
			{/if}
		</section>

		<!-- RIGHT: the Dump -->
		<section class="dump" aria-label="The Dump">
			<h2>Dump</h2>
			{#each data.unsorted.filter((t) => !sortedAway[t.id]) as t (t.id)}
				<div class="unsorted">
					<div class="row">
						<button type="button" class="arrow" aria-expanded={asking === t.id} aria-label="Sort and bump to {data.which}: {t.title}" onclick={() => (asking = asking === t.id ? null : t.id)}>←</button>
						<div>
							<div class="title">{t.title}</div>
							<div class="meta needs">needs sorting</div>
						</div>
					</div>
					{#if asking === t.id}
						<form method="POST" action={act('sortAndPlan')} use:enhance={sortAndMove(t.id)} class="ask">
							<input type="hidden" name="id" value={t.id} />
							<input type="hidden" name="day" value={data.which} />
							<SortChips key={t.id} categories={data.categories} suggestion={t.ai_suggestion} compact />
							<button>Sort and move to {data.which}</button>
						</form>
					{/if}
				</div>
			{/each}
			<ul class="tasks">
				{#each dumpList as t (t.id)}
					<li in:receive={{ key: t.id }} out:send={{ key: t.id }} animate:flip={{ duration: 250 }}>
						<form method="POST" action={act('planOn')} use:enhance={move(t.id, 'day')} class="bump">
							<input type="hidden" name="id" value={t.id} />
							<input type="hidden" name="day" value={data.which} />
							<button class="arrow" aria-label="Bump to {data.which}: {t.title}">←</button>
						</form>
						<div>
							<div class="title">{t.title}</div>
							<div class="meta">{rankLabel(t.rank)}{t.due_date ? ` · due ${shortDate(t.due_date)}` : ''} · {time(t)}</div>
						</div>
					</li>
				{/each}
			</ul>
			{#if dumpList.length === 0 && data.unsorted.length === 0}<p class="small">The Dump is empty.</p>{/if}
		</section>
	</div>
</main>

<style>
	main { max-width: 60rem; margin: 0 auto; padding: 0 0.75rem; }
	.head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
	.links { display: flex; gap: 0.9rem; }
	.review { font-family: var(--font-mono); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; }
	.switch { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
	.switch a { flex: 1; text-align: center; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); color: inherit; text-decoration: none; font-size: 0.9rem; }
	.switch a[aria-current='page'] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.75rem; align-items: start; }
	section { min-width: 0; }
	.day { border-right: 1px solid var(--line); padding-right: 0.75rem; }
	h2 { margin: 0 0 0.5rem; font-size: 1.1rem; }
	ul { padding: 0; margin: 0; }
	li { list-style: none; }
	.tasks li { padding: 0.45rem 0.4rem; border-bottom: 1px solid var(--line); background: var(--bg); }
	.tasks li.frog { background: var(--hot-soft); border-radius: var(--radius); }
	.tasks li.little { background: var(--hot-soft); border-radius: var(--radius); }
	.dump li { display: flex; gap: 0.5rem; align-items: flex-start; }
	.title { font-weight: 500; font-size: 0.95rem; overflow-wrap: anywhere; }
	.meta, .small { font-size: 0.8rem; color: var(--muted); }
	.btns { display: flex; flex-wrap: nowrap; gap: 0.2rem; margin-top: 0.25rem; }
	.btns button { min-width: 1.9rem; padding: 0.2rem 0.35rem; font-size: 0.8rem; }
	.btns .small-frog { font-size: 0.7rem; }
	button { font: inherit; font-size: 0.8rem; padding: 0.3rem 0.55rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	button.arrow { background: var(--accent); font-weight: 700; }
	.bump button { min-width: 2.2rem; min-height: 2.2rem; font-size: 1rem; }
	.events li { display: flex; gap: 0.4rem; align-items: center; font-size: 0.85rem; padding: 0.3rem 0; border-bottom: 1px dashed var(--line); }
	.events .when { font-variant-numeric: tabular-nums; color: var(--muted); white-space: nowrap; }
	.events .title { flex: 1; font-size: 0.85rem; }
	button.x { background: none; color: var(--danger); font-size: 1rem; padding: 0 0.3rem; }
	details { margin-bottom: 0.5rem; font-size: 0.85rem; }
	summary { cursor: pointer; color: var(--muted); }
	.mini { display: grid; gap: 0.4rem; margin-top: 0.4rem; }
	.mini label { display: grid; gap: 0.15rem; font-size: 0.8rem; }
	.mini .check { display: flex; gap: 0.3rem; align-items: center; }
	.mini input { width: 100%; box-sizing: border-box; min-width: 0; font: inherit; font-size: 0.85rem; padding: 0.3rem 0.4rem; border-radius: var(--radius); border: 1px solid var(--line); }
	.load { margin-top: 1rem; padding: 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); font-size: 0.85rem; }
	.load p { margin: 0.3rem 0 0; }
	.load.room strong { color: var(--accent-text); }
	.load.big { border-color: var(--hot); }
	.load.big strong { color: var(--hot-text); }
	.load.over { border-color: var(--danger); }
	.load.over strong { color: var(--danger); }
	.bar { position: relative; height: 0.5rem; background: var(--line); border-radius: var(--radius); margin-top: 0.35rem; overflow: hidden; }
	.bar span { display: block; height: 100%; background: var(--accent); }
	.load.over .bar span { background: var(--danger); }
	.bar i { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--danger); }
	.unsorted { padding: 0.45rem 0.4rem; border-bottom: 1px dashed var(--line); }
	.unsorted .row { display: flex; gap: 0.5rem; align-items: flex-start; }
	.unsorted .arrow { min-width: 2.2rem; min-height: 2.2rem; font-size: 1rem; background: var(--hot); }
	.needs { color: var(--hot-text); font-style: italic; }
	.ask { margin-top: 0.4rem; display: grid; gap: 0.3rem; }
	.estimate { font-style: italic; color: var(--hot-text); }
	.confirm { margin-top: 0.75rem; width: 100%; padding: 0.6rem; font-size: 0.95rem; }
	.confirmed { color: var(--accent-text); font-weight: 600; }
</style>
