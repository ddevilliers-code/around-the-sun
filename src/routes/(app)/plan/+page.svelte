<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch Z-2 (24 Dec 2026): calm rows on both sides. A row shows the rank's edge, its name with
	// its facts under it, one main button (← onto the day, → back to the Dump) and "more". Every
	// other action is still here: it shows when the mouse is on the row, when you reach it with
	// the keyboard, or on a line of its own after "more". The day switch and the phone's
	// Day | Dump switch are the one shared switch, and the day ends with one next step.
	import { enhance } from '$app/forms';
	import { addLine, keepForm } from '#lib/forms.ts';
	import { onReveal } from '#lib/show-hit.ts';
	import type { SubmitFunction } from '$app/forms';
	import { crossfade } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { onMount, tick } from 'svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import SortRow from '#lib/components/SortRow.svelte';
	import QuickTools from '#lib/components/QuickTools.svelte';
	import WorkBlock from '#lib/components/WorkBlock.svelte';
	import WorkForm from '#lib/components/WorkForm.svelte';
	import { dragHandle } from '#lib/drag-order.ts';
	import TaskEdit from '#lib/components/TaskEdit.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import GoogleSync from '#lib/components/GoogleSync.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import VoiceDump, { type AppliedResult, type EditsResult, type VoiceResult } from '#lib/components/VoiceDump.svelte';
	import { applyFrozenOrder, DEFAULT_DUMP_SORT, DUMP_SORTS, DUMP_SORT_KEY, duplicateOf, isDumpSort, moveItem, sortDump, splitDated, type DumpSort } from '#lib/dump-sort.ts';
	import { page } from '$app/state';
	import { remember, remembered } from '#lib/device.ts';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import EventForm from '#lib/components/EventForm.svelte';
	import Seg from '#lib/components/Seg.svelte';
	import NextStep from '#lib/components/NextStep.svelte';
	import RankEdge from '#lib/components/RankEdge.svelte';
	import Mark from '#lib/components/Mark.svelte';
	import { needsSorting } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';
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
	// While dragging (or saving a new order): the ids of the un-crowned tasks, in the new order.
	let order = $state<string[] | null>(null);
	let dragging = $state<string | null>(null);
	const orderAt = (t: T) => {
		const i = order?.indexOf(t.id) ?? -1;
		return i === -1 ? Infinity : i;
	};
	const dayList = $derived<T[]>(
		[...data.dayTasks.filter((t) => moving[t.id] !== 'dump'), ...data.dump.filter((t) => moving[t.id] === 'day')].sort(
			(a, b) => crownOrder(a) - crownOrder(b) || (order ? (orderAt(a) === orderAt(b) ? 0 : orderAt(a) < orderAt(b) ? -1 : 1) : 0)
		)
	);
	const plainIds = () => dayList.filter((t) => crownOrder(t) === 2).map((t) => t.id);

	// Saving the order: a hidden form, so it goes through the usual form action.
	let orderForm = $state<HTMLFormElement>();
	let orderIds = $state<string[]>([]);
	async function saveOrder(ids: string[]) {
		orderIds = ids;
		await tick();
		orderForm?.requestSubmit();
	}
	const savedOrder: SubmitFunction = () => async ({ update }) => {
		await update({ reset: false });
		order = null;
	};
	const drag = (id: string) => ({
		id,
		onstart: (x: string) => {
			dragging = x;
			order = plainIds();
		},
		onover: (over: string) => {
			if (!order || !dragging) return;
			const to = order.indexOf(over);
			if (to !== -1) order = moveItem(order, order.indexOf(dragging), to);
		},
		ondrop: () => {
			const before = data.dayTasks.filter((t) => crownOrder(t) === 2).map((t) => t.id).join();
			dragging = null;
			if (order && order.join() !== before) saveOrder(order);
			else order = null;
		}
	});
	// Keyboard: arrow keys on the handle move the task up or down.
	function keyMove(e: KeyboardEvent, id: string) {
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault();
		const ids = plainIds();
		const from = ids.indexOf(id);
		const to = from + (e.key === 'ArrowUp' ? -1 : 1);
		if (from === -1 || to < 0 || to >= ids.length) return;
		order = moveItem(ids, from, to);
		saveOrder(order);
		tick().then(() => document.querySelector<HTMLElement>(`[data-order-id="${id}"] .handle`)?.focus());
	}
	// The Dump's sort menu: remembered on this device.
	let sortBy = $state<DumpSort>(DEFAULT_DUMP_SORT);
	onMount(() => {
		const saved = remembered(DUMP_SORT_KEY);
		if (isDumpSort(saved)) sortBy = saved;
	});
	function chooseSort(how: DumpSort) {
		sortBy = how;
		panel = '';
		remember(DUMP_SORT_KEY, how);
	}
	const sortLabel = $derived(DUMP_SORTS.find((x) => x.value === sortBy)?.short ?? '');

	// On a phone (under 600px) one side shows at a time: the Day | Dump switch (batch I-0).
	// Remembered on this device. iPad and computer show both side by side, as before.
	const SIDE_KEY = 'ats-plan-side';
	let side = $state<'day' | 'dump'>('day');
	onMount(() => {
		if (remembered(SIDE_KEY) === 'dump') side = 'dump';
	});
	function showSide(which: 'day' | 'dump') {
		side = which;
		remember(SIDE_KEY, which);
	}

	// Ticked or deleted from the Dump: gone straight away while saving.
	let hidden = $state<Record<string, true>>({});
	const dumpList = $derived<T[]>(
		sortDump(
			[...data.dump.filter((t) => moving[t.id] !== 'day'), ...data.dayTasks.filter((t) => moving[t.id] === 'dump')].filter(
				(t) => !hidden[t.id]
			),
			sortBy,
			data.categories,
			data.today
		)
	);
	const unsortedSorted = $derived(sortDump(data.unsorted, sortBy, data.categories));
	// Dated items (with a due date) sit in their own group, ordered by date (ADD-LATER 28).
	// Batch T-1: in "Most urgent first", anything due by tomorrow goes to the top of the main list instead.
	const split = $derived(splitDated(dumpList, sortBy === DEFAULT_DUMP_SORT ? data.today : null));
	const datedSorted = $derived(sortDump(split.dated, sortBy === DEFAULT_DUMP_SORT ? 'due' : sortBy, data.categories));
	// Tapping a flag or picking a category doesn't make the list jump: the order stays put
	// until you tap Re-sort (ADD-LATER 26).
	let frozen = $state<string[] | null>(null);
	const freeze = () => {
		if (!frozen) frozen = [...unsortedSorted, ...split.ranked, ...datedSorted].map((t) => t.id);
	};
	const unsortedList = $derived(applyFrozenOrder(unsortedSorted, frozen));
	const rankedList = $derived(applyFrozenOrder(split.ranked, frozen));
	const datedList = $derived(applyFrozenOrder(datedSorted, frozen));
	const outOfOrder = $derived(
		!!frozen &&
			[...unsortedList, ...rankedList, ...datedList].map((t) => t.id).join() !== [...unsortedSorted, ...split.ranked, ...datedSorted].map((t) => t.id).join()
	);
	// Possible duplicates across the Dump and the day (ADD-LATER 5): marked, never merged.
	const dupes = $derived(duplicateOf([...data.unsorted, ...data.dump, ...data.dayTasks]));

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
	const query = $derived(data.which === 'tomorrow' ? 'day=tomorrow&' : '');
	// Which task has its edit box open (one at a time).
	let editing = $state<string | null>(null);
	// Which day row shows its other actions on a line of their own ("more"; one at a time).
	let more = $state<string | null>(null);
	const days = $derived([
		{ value: 'today', label: `Today · ${shortDate(data.today)}`, href: '/plan' },
		{ value: 'tomorrow', label: `Tomorrow · ${shortDate(data.tomorrow)}`, href: '/plan?day=tomorrow' }
	]);
	const hide = (id: string): SubmitFunction => () => {
		hidden[id] = true;
		if (editing === id) editing = null;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				delete hidden[id];
			}
		};
	};
	const saveEdit: SubmitFunction = () => {
		editing = null;
		return async ({ update }) => update({ reset: false });
	};

	// The Dump's toolbar: one box open at a time, shown full width above both columns.
	let panel = $state<'' | 'voice' | 'paste' | 'add' | 'sort'>('');
	const openPanel = (which: typeof panel) => (panel = panel === which ? '' : which);
	const voiceResult = $derived(form && 'voice' in form ? (form.voice as VoiceResult | null) : null);
	const editsResult = $derived(form && 'edits' in form ? (form.edits as EditsResult | null) : null);
	const appliedResult = $derived(form && 'applied' in form ? (form.applied as AppliedResult | null) : null);

	// Quick add: shows straight away, greyed out until saved; the box stays open for the next one.
	let saving = $state<string[]>([]);
	const capture = addLine({
		start: (title) => (saving = [...saving, title]),
		end: (title) => (saving = saving.filter((t) => t !== title))
	});
	const quiet: SubmitFunction = keepForm;
	// The "change hours" and "add event" boxes close after a successful save.
	let awakeOpen = $state(false);
	let eventOpen = $state(false);
	let workOpen = $state(false);
	const closeOnSave = (close: () => void): SubmitFunction => () => async ({ result, update }) => {
		await update({ reset: result.type === 'success' });
		if (result.type === 'success') close();
	};

	const time = (t: T) => t.estimate.label + (t.worked ? ` · worked ${t.worked} min` : '');
	const timerForm = timerSubmit();
	const levelLabel = { room: 'Room to breathe', big: 'Big day', over: 'Overloaded' } as const;
	const pct = $derived(data.check.free > 0 ? Math.min(100, Math.round((data.check.planned / data.check.free) * 100)) : 100);
</script>

{#snippet dumpRow(t: T)}
		<li data-hit={t.id} class="calm" in:receive={{ key: t.id }} out:send={{ key: t.id }}>
			<div class="row">
				<RankEdge rank={t.rank} />
				<form method="POST" action={act('planOn')} use:enhance={move(t.id, 'day')} class="bump">
					<input type="hidden" name="id" value={t.id} />
					<input type="hidden" name="day" value={data.which} />
					<button class="arrow" aria-label="Bump to {data.which}: {t.title}" title="Bump to {data.which}">←</button>
				</form>
				<form method="POST" action={act('tick')} use:enhance={hide(t.id)} class="tickbox">
					<input type="hidden" name="id" value={t.id} />
					<Mark on={false} label="Tick done: {t.title}" title="Tick done" />
				</form>
				<div class="text">
					<span class="title">{t.title}{#if dupes[t.id]}{' '}<span class="dup" title="Possible duplicate of “{dupes[t.id]}”" aria-label="Possible duplicate of {dupes[t.id]}">≈</span>{/if}</span>
					<span class="meta">{#if t.due_date}<span class="date" title="Has a date: {shortDate(t.due_date)}"><Icon name="calendar" size={13} />{shortDate(t.due_date)}</span>{' · '}{/if}{time(t)}</span>
				</div>
				<QuickTools task={t} categories={data.categories} used={data.used} {query} editing={editing === t.id} onedit={() => (editing = editing === t.id ? null : t.id)} remove={hide(t.id)} />
			</div>
			{#if editing === t.id}
				<TaskEdit task={t} categories={data.categories} goals={data.goals} {query} submit={saveEdit} onclose={() => (editing = null)} narrow />
			{/if}
		</li>
{/snippet}

<GoogleSync due={data.googleDue} />
<main class="page">
	<PageHead title="Day planner">
		{#snippet actions()}<Seg label="Which day" options={days} current={data.which} />{/snippet}
	</PageHead>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} base={data.which === 'tomorrow' ? '?day=tomorrow&' : '?'} />

	{#if panel}
		<div class="panel">
			{#if panel === 'voice' || panel === 'paste'}
				{#key panel}
					<VoiceDump ai={data.ai} result={voiceResult} edits={editsResult} applied={appliedResult} only={panel} {query} />
				{/key}
			{:else if panel === 'add'}
				<form method="POST" action={act('capture')} class="capture" use:enhance={capture}>
					<!-- svelte-ignore a11y_autofocus -->
					<input name="title" placeholder="Get it out of your head…" maxlength="200" autocomplete="off" required aria-label="New item" autofocus />
					<button>Add</button>
				</form>
				<p class="small">Lands in the Dump as “needs sorting”.</p>
			{:else if panel === 'sort'}
				<fieldset class="sorts">
					<legend>Sort the Dump by</legend>
					{#each DUMP_SORTS as o (o.value)}
						<button type="button" class:on={sortBy === o.value} aria-pressed={sortBy === o.value} onclick={() => chooseSort(o.value)}>{o.label}</button>
					{/each}
				</fieldset>
			{/if}
			<button type="button" class="close" onclick={() => (panel = '')} aria-label="Close">×</button>
		</div>
	{/if}

	<div class="sides">
		<Seg
			wide
			label="Show the day or the Dump"
			current={side}
			onpick={(v) => showSide(v === 'dump' ? 'dump' : 'day')}
			options={[
				{ value: 'day', label: 'Day', count: dayList.length },
				{ value: 'dump', label: data.unsorted.length ? 'Dump · to sort' : 'Dump', count: data.unsorted.length || dumpList.length }
			]}
		/>
	</div>

	<!-- Batch Y-1: a search result on the other side (a phone shows one at a time) brings that side up, for this visit. -->
	<div class="columns" data-side={side} use:onReveal={(el) => (side = el.closest('.dump') ? 'dump' : 'day')}>
		<!-- LEFT: the day -->
		<section class="day" aria-label="The day">
			<Fold key="plan-day" title={data.which === 'tomorrow' ? 'Tomorrow' : 'Today'} keep>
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

			{#if data.habits.blocks.length}
				<!-- Batch L-2: the day's habit blocks, already in place before the day starts. -->
				<ul class="events habit-blocks">
					{#each data.habits.blocks as b (b.id)}
						<li>
							<span class="when">{b.starts}–{b.ends}</span>
							<span class="title">{b.title}: {b.habits.map((h) => `${h.ticked ? '✓ ' : ''}${h.name}`).join(', ')}</span>
						</li>
					{/each}
				</ul>
			{/if}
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
			{#if data.google.length}
				<ul class="events google">
					{#each data.google as e (e.id)}
						<li title="From Google Calendar (read-only here)">
							<span class="when">{e.starts && e.ends ? `${hhmm(e.starts)}–${hhmm(e.ends)}` : 'all day'}</span>
							<span class="title">{e.title}</span>
							<span class="gtag">G</span>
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
			<details class="add-event" bind:open={workOpen}>
				<summary>+ Work</summary>
				<WorkForm day={data.day} kind={data.workKind} {query} onclose={() => (workOpen = false)} />
			</details>
			{#each data.blocks as b (b.id)}
				<WorkBlock block={b} tasks={data.nested.filter((t) => t.block_id === b.id)} {query} />
			{/each}

			<form method="POST" action={act('reorderDay')} use:enhance={savedOrder} bind:this={orderForm} hidden>
				<input type="hidden" name="day" value={data.day} />
				{#each orderIds as id (id)}<input type="hidden" name="ids" value={id} />{/each}
			</form>
			<ul class="tasks">
				{#each dayList as t (t.id)}
					{@const plain = !isFrog(t) && !isLittle(t)}
					<li
						data-hit={t.id}
						in:receive={{ key: t.id }}
						out:send={{ key: t.id }}
						animate:flip={{ duration: dragging ? 120 : 250 }}
						class:frog={isFrog(t)}
						class:little={isLittle(t)}
						class:dragging={dragging === t.id}
						data-order-id={plain ? t.id : undefined}
					>
						<div class="day-line">
							<RankEdge rank={t.rank} />
							{#if plain}
								<button type="button" class="handle hit" use:dragHandle={drag(t.id)} onkeydown={(e) => keyMove(e, t.id)} title="Drag to put in order (or use the arrow keys)" aria-label="Move up or down: {t.title}">⠿</button>
							{/if}
							<div class="text">
								<span class="title">{isFrog(t) ? '🐸 ' : isLittle(t) ? '🐸 little · ' : ''}{t.title}</span>
								<span class="meta">{#if needsSorting(t)}<span class="sortme">needs sorting</span>{' · '}{/if}{time(t)}</span>
							</div>
							<div class="rest" class:show={more === t.id}>
								<div class="rest-in">
									<form method="POST" action={page.data.timer?.task_id === t.id ? '/timer?/stop' : '/timer?/start'} use:enhance={timerForm}>
										<input type="hidden" name="task" value={t.id} />
										<button class="plain" title={page.data.timer?.task_id === t.id ? 'Stop timing' : 'Time it'} aria-label="{page.data.timer?.task_id === t.id ? 'Stop timing' : 'Time'}: {t.title}">{page.data.timer?.task_id === t.id ? '■ Stop' : '⏱'}</button>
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
									{#each data.blocks.filter((x) => !x.done_at) as blk (blk.id)}
										<form method="POST" action={act('nestTask')} use:enhance={quiet}>
											<input type="hidden" name="id" value={t.id} />
											<input type="hidden" name="block" value={blk.id} />
											<button class="plain icon tuck" title="Tuck into {blk.title}" aria-label="Tuck into {blk.title}: {t.title}">⤓</button>
										</form>
									{/each}
									<button type="button" class="plain icon" title="Edit (time needed, title, rank…)" aria-label="Edit: {t.title}" aria-expanded={editing === t.id} onclick={() => (editing = editing === t.id ? null : t.id)}><Icon name="pen" size={15} /></button>
								</div>
							</div>
							<!-- The one main button: back to the Dump (the mirror of the Dump's ←). -->
							<form method="POST" action={act('offToday')} use:enhance={move(t.id, 'dump')} class="main">
								<input type="hidden" name="id" value={t.id} />
								<button class="arrow" aria-label="Back to the Dump: {t.title}" title="Back to the Dump">→</button>
							</form>
							<button type="button" class="more" onclick={() => (more = more === t.id ? null : t.id)} aria-expanded={more === t.id} title={more === t.id ? 'Fewer actions' : 'More actions'} aria-label="More actions: {t.title}"><Icon name="dots" size={16} /></button>
						</div>
						{#if editing === t.id}
							<TaskEdit task={t} categories={data.categories} goals={data.goals} {query} submit={saveEdit} onclose={() => (editing = null)} narrow />
						{/if}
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
				{#if data.habits.blocks.length || data.habits.untimedMinutes}
					<!-- Batch L-2: habits sit in the day as blocks at set times (Settings → Awake hours); they're already out of the free time above. -->
					<p class="habit-time">
						<span class="mono">HABITS</span>
						{[...data.habits.blocks.map((b) => `${b.title} ${duration(b.minutes)}`), ...(data.habits.untimedMinutes ? [`no set time ${duration(data.habits.untimedMinutes)} (counted as planned)`] : [])].join(' · ')}
					</p>
				{/if}
				{#if data.pastBed}<p class="estimate">Night habits end {data.pastBed} min after bedtime.</p>{/if}
				{#if data.habits.unset}
					<p class="estimate">{data.habits.unset} habit{data.habits.unset === 1 ? ' has' : 's have'} no time set, so {data.habits.unset === 1 ? 'it adds' : 'they add'} nothing. <a href="/habits">Set a time</a></p>
				{/if}
			</div>

			{#if data.which === 'tomorrow'}
				{#if data.info.confirmedAt}
					<NextStep done title="Tomorrow is set" note="it is planned and waiting for the morning" />
				{:else}
					<form method="POST" action={act('confirmDay')} use:enhance={quiet}>
						<input type="hidden" name="day" value={data.day} />
						<button class="confirm go lg">Confirm tomorrow</button>
					</form>
				{/if}
			{/if}
			</Fold>
		</section>

		<!-- RIGHT: the Dump -->
		<section class="dump" aria-label="The Dump" onsubmitcapture={freeze}>
			<Fold key="plan-dump" title="Dump" keep>
			{#snippet aside()}
				<div class="toolbar" role="toolbar" aria-label="Dump tools">
					<button type="button" title="Voice dump" aria-label="Voice dump" aria-expanded={panel === 'voice'} onclick={() => openPanel('voice')}><Icon name="mic" /></button>
					<button type="button" title="Paste in an email or message" aria-label="Paste in" aria-expanded={panel === 'paste'} onclick={() => openPanel('paste')}><Icon name="paste" /></button>
					<button type="button" title="Add one thing" aria-label="Add" aria-expanded={panel === 'add'} onclick={() => openPanel('add')}><Icon name="plus" /></button>
					<button type="button" title="Sort: {sortLabel}" aria-label="Sort (now: {sortLabel})" aria-expanded={panel === 'sort'} onclick={() => openPanel('sort')} class:sorted={sortBy !== DEFAULT_DUMP_SORT}><Icon name="sort" /></button>
					<button type="button" class="resort" class:attention={outOfOrder} disabled={!outOfOrder} title={outOfOrder ? 'Re-sort: put everything back in order' : 'In order'} aria-label="Re-sort the Dump" onclick={() => (frozen = null)}><Icon name="resort" /></button>
				</div>
			{/snippet}
			{#if sortBy !== DEFAULT_DUMP_SORT}<p class="small sorted-by">Sorted: {sortLabel}</p>{/if}

			{#if data.unsorted.some((t) => t.ai_suggestion?.category_id && t.ai_suggestion?.rank)}
				<form method="POST" action={act('acceptAll')} use:enhance={quiet} class="accept-all">
					<button>✓ Accept all suggestions</button>
				</form>
			{/if}
			<ul class="unsorted-list">
				{#each saving as title, i (i)}
					<li class="saving">{title} <span class="small">saving…</span></li>
				{/each}
				{#each unsortedList as t (t.id)}
					<SortRow task={t} categories={data.categories} used={data.used} {query} bumpTo={data.which} dupOf={dupes[t.id] ?? null} goals={data.goals} />
				{/each}
			</ul>
			<ul class="tasks">
				{#each rankedList as t (t.id)}{@render dumpRow(t)}{/each}
			</ul>
			{#if datedList.length}
				<Fold key="plan-dump-dated" title="Has a date" level="h3" class="group" keep>
					<ul class="tasks">
						{#each datedList as t (t.id)}{@render dumpRow(t)}{/each}
					</ul>
				</Fold>
			{/if}
			{#if dumpList.length === 0 && data.unsorted.length === 0}<p class="small">The Dump is empty.</p>{/if}

			<!-- Batch L-1: one quiet question about an item that's sat here 60 days. -->
			{#if data.stillWant && !hidden[data.stillWant.id]}
				{@const s = data.stillWant}
				<div class="still-want">
					<p class="small">Still want this? <strong>{s.title}</strong> <span class="muted">(in the Dump since {shortDate((s.kept_at ?? s.created_at).slice(0, 10))})</span></p>
					<div class="still-btns">
						<form method="POST" action={act('keep')} use:enhance={hide(s.id)}><input type="hidden" name="id" value={s.id} /><button class="plain">Keep</button></form>
						<form method="POST" action={act('someday')} use:enhance={hide(s.id)}><input type="hidden" name="id" value={s.id} /><button class="plain">Someday</button></form>
						<form method="POST" action={act('remove')} use:enhance={hide(s.id)}><input type="hidden" name="id" value={s.id} /><button class="plain">Delete</button></form>
					</div>
				</div>
			{/if}

			<!-- Batch L-1: waiting on someone, and Someday: out of the way, folded. -->
			{#if data.waiting.length}
				<details class="shelf">
					<summary>Waiting on someone ({data.waiting.length})</summary>
					<ul class="tasks">
						{#each data.waiting.filter((t) => !hidden[t.id]) as t (t.id)}
							<li class="shelf-row" data-hit={t.id}>
								<span class="t">{t.title} <span class="small muted">· waiting on {t.waiting_on}</span></span>
								<form method="POST" action={act('stopWaiting')} use:enhance={hide(t.id)}><input type="hidden" name="id" value={t.id} /><button class="plain">Not waiting now</button></form>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
			{#if data.someday.length}
				<details class="shelf">
					<summary>Someday ({data.someday.length})</summary>
					<ul class="tasks">
						{#each data.someday.filter((t) => !hidden[t.id]) as t (t.id)}
							<li class="shelf-row" data-hit={t.id}>
								<span class="t">{t.title}</span>
								<form method="POST" action={act('someday')} use:enhance={hide(t.id)}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="on" value="off" /><button class="plain">Back to the Dump</button></form>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
			</Fold>
		</section>
	</div>

	{#if data.which === 'today'}
		<NextStep title="Start my day" note={dayList.length ? `${dayList.length} on today, the frog first` : 'nothing is on today yet'} href="/today" />
	{/if}
</main>

<style>
	.columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--gap-3); align-items: start; margin-top: var(--gap-3); }
	/* The Day | Dump switch: only on a phone. */
	.sides { display: none; }
	@media (max-width: 600px) {
		.sides { display: block; margin: var(--gap-2) 0 var(--gap-3); }
		.columns { grid-template-columns: minmax(0, 1fr); margin-top: 0; }
		.columns[data-side='day'] .dump, .columns[data-side='dump'] .day { display: none; }
	}
	section { min-width: 0; }
	ul { padding: 0; margin: 0; }
	li { list-style: none; }
	/* Batch L-1: "Still want this?", Waiting on someone, Someday. */
	.still-want { margin: 0.75rem 0; padding: 0.5rem 0.6rem; border: 1px dashed var(--line); border-radius: var(--radius); }
	.still-want p { margin: 0 0 0.4rem; }
	.still-btns { display: flex; gap: 0.4rem; flex-wrap: wrap; }
	.still-btns form, .shelf-row form { display: contents; }
	.muted { color: var(--muted); }
	.shelf { margin-top: 0.75rem; }
	.shelf summary { cursor: pointer; font-family: var(--font-mono); font-size: var(--t-small); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); min-height: var(--ctl-sm); display: flex; align-items: center; }
	.shelf-row { display: flex; gap: 0.5rem; align-items: center; justify-content: space-between; }
	.shelf-row .t { min-width: 0; overflow-wrap: anywhere; }
	.still-btns button.plain, .shelf-row button.plain { padding: 0 0.7rem; font-size: var(--t-body); }
	.tasks li { position: relative; padding: 0.3rem 0.25rem 0.3rem 0.7rem; border-bottom: 1px solid var(--line); background: var(--panel); }
	.tasks li:last-child { border-bottom: none; }
	.tasks li.frog { background: var(--hot-soft); border-radius: var(--radius); }
	.tasks li.little { background: var(--hot-soft); border-radius: var(--radius); }
	/* Day and Dump fold (batch N-0): the heading line keeps the old look (Fold's own parts need :global). */
	.columns > section > :global(.fold) { margin-top: 0; }
	.columns > section > :global(.fold > .head) { flex-wrap: wrap; align-items: center; gap: 0.25rem; margin-bottom: 0.4rem; min-width: 0; }
	.columns > section > :global(.fold > .head h2) { margin: 0; }
	@media (max-width: 480px) { .toolbar button { width: 1.55rem !important; } .dump > :global(.fold > .head h2) { letter-spacing: 0.06em; } }
	.toolbar { display: flex; }
	.toolbar button {
		display: grid; place-items: center; width: 1.9rem; height: var(--ctl-sm); min-height: 0; padding: 0;
		background: none; color: var(--muted); border: none; border-radius: var(--radius);
	}
	.toolbar button[aria-expanded='true'] { background: var(--pick-bg); color: var(--pick-ink); }
	.toolbar button.sorted { color: var(--accent-text); }
	.sorted-by { margin: -0.2rem 0 0.3rem; }
	.panel { position: relative; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.6rem 2rem 0.6rem 0.6rem; margin-bottom: 0.75rem; background: var(--panel); }
	.panel :global(.voice) { border: none; padding: 0; margin: 0; }
	.panel .close { position: absolute; top: 0.25rem; right: 0.25rem; padding: 0 0.45rem; border: none; background: none; color: var(--muted); font-size: var(--t-head); }
	.capture { display: flex; gap: 0.5rem; }
	.capture input { flex: 1; min-width: 0; }
	.capture button { min-height: var(--ctl); padding: 0 0.9rem; font-size: var(--t-body); }
	.sorts { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.35rem; }
	.sorts legend { font-size: var(--t-small); color: var(--muted); margin-bottom: 0.3rem; padding: 0; }
	.sorts button { font-size: var(--t-body); }
	.sorts button.on { background: var(--pick-bg); color: var(--pick-ink); border-color: var(--pick-line); }
	.accept-all { margin-bottom: 0.3rem; }
	.unsorted-list .saving { list-style: none; padding: 0.45rem 0; color: var(--muted); border-bottom: 1px dashed var(--line); font-size: var(--t-body); }
	button.plain.icon { display: inline-grid; place-items: center; border: none; background: none; color: var(--muted); }
	button.plain.icon.tuck { font-size: var(--t-head); }
	.toolbar button.resort:disabled { opacity: 0.35; cursor: default; }
	.toolbar button.resort.attention { color: var(--hot-text); }
	.dump :global(.fold.group > .head h3) { font-size: var(--t-small); text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin: 0.8rem 0 0.2rem; font-weight: 600; }
	.date { display: inline-flex; gap: 0.2rem; align-items: center; color: var(--accent-text); }
	.dup { font-weight: 700; color: var(--hot-text); }
	/* A row on either side: the name over its facts, then the one main button and "more". */
	.row, .day-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.5rem; }
	.text { flex: 1 1 4.5rem; min-width: 0; display: grid; }
	.meta .sortme { color: var(--hot-text); font-weight: 600; }
	.main { display: contents; }
	.more { flex: none; display: grid; place-items: center; min-width: var(--ctl-sm); padding: 0; border-color: transparent; background: none; color: var(--muted); }
	.more[aria-expanded='true'] { border-color: var(--pick-line); background: var(--pick-bg); color: var(--pick-ink); }
	/* A day row's other actions. At rest they are out of sight, but still there for the keyboard
	   and a screen reader. They lie over the end of the name, so nothing on the row moves. */
	.rest { position: relative; flex: none; align-self: stretch; width: 0; }
	.rest-in { position: absolute; right: 0; top: 0; bottom: 0; display: flex; align-items: center; gap: 0.2rem; padding-left: 0.4rem; background: var(--panel-2); box-shadow: -0.6rem 0 0.5rem var(--panel-2); opacity: 0; pointer-events: none; }
	.rest-in:focus-within, .tasks li:has(:focus-visible) .rest-in { opacity: 1; pointer-events: auto; }
	.tasks li:has(:focus-visible) { background: var(--panel-2); }
	@media (hover: hover) and (pointer: fine) {
		.tasks li:hover { background: var(--panel-2); }
		.tasks li:hover .rest-in { opacity: 1; pointer-events: auto; }
	}
	/* After "more": a line of their own under the name. */
	.rest.show { order: 5; flex: 1 0 100%; width: auto; }
	.rest.show .rest-in { position: static; flex-wrap: wrap; justify-content: flex-end; padding: 0; background: none; box-shadow: none; opacity: 1; pointer-events: auto; }
	.rest-in form { display: contents; }
	.rest-in button { min-width: 1.9rem; padding: 0 0.35rem; white-space: nowrap; }
	.tickbox { display: grid; flex: none; }
	.bump button { min-width: 1.7rem; width: 1.7rem; padding: 0; }
	/* Day rows: the drag handle. */
	.handle {
		flex: none; width: 1.3rem; min-width: 0; height: 1.5rem; min-height: 0; padding: 0; margin-left: -0.2rem;
		border: none; background: none; color: var(--muted); font-size: var(--t-head); line-height: 1; cursor: grab; user-select: none;
	}
	.handle:active { cursor: grabbing; }
	.tasks li.dragging { outline: 2px solid var(--accent); border-radius: var(--radius); position: relative; z-index: 1; }
	button.plain.icon[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.title { font-weight: 600; font-size: var(--t-body); overflow-wrap: anywhere; }
	@media (pointer: coarse) { .tasks .title { font-size: var(--t-head); } }
	.meta, .small { font-size: var(--t-small); color: var(--muted); }
	@media (min-width: 900px) { .toolbar button { width: 2.3rem; height: var(--ctl); min-height: 0; } }
	button { min-height: var(--ctl-sm); padding: 0 0.55rem; font-size: var(--t-small); }
	button.arrow { border-color: var(--accent); color: var(--accent-text); }
	.bump button { min-width: 2rem; min-height: var(--ctl-sm); font-size: var(--t-head); }
	.events li { display: flex; gap: 0.4rem; align-items: center; font-size: var(--t-body); padding: 0.3rem 0; border-bottom: 1px dashed var(--line); }
	.events .when { font-variant-numeric: tabular-nums; color: var(--muted); white-space: nowrap; }
	.events .title { flex: 1; font-size: var(--t-body); }
	button.x { border: none; background: none; color: var(--danger); font-size: var(--t-head); padding: 0 0.3rem; }
	.events.google li { color: var(--muted); border-bottom-style: dotted; }
	.gtag { font-size: var(--t-small); border: 1px solid var(--line); padding: 0 0.25rem; border-radius: 2px; }
	details { margin-bottom: 0.5rem; font-size: var(--t-body); }
	summary { cursor: pointer; color: var(--muted); }
	.mini { display: grid; gap: 0.4rem; margin-top: 0.4rem; }
	.mini label { display: grid; gap: 0.15rem; font-size: var(--t-small); }
	.mini .check { display: flex; gap: 0.3rem; align-items: center; }
	.mini input { width: 100%; box-sizing: border-box; min-width: 0; min-height: var(--ctl-sm); padding: 0 0.4rem; }
	.load { margin-top: var(--gap-3); padding: 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); font-size: var(--t-body); }
	.load p { margin: 0.25rem 0 0; }
	.habit-time { font-size: var(--t-body); }
	.habit-time .mono { font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); letter-spacing: 0.06em; margin-right: 0.3rem; }
	.load.room strong { color: var(--accent-text); }
	.load.big { border-color: var(--hot); }
	.load.big strong { color: var(--hot-text); }
	.load.over { border-color: var(--danger); }
	.load.over strong { color: var(--danger); }
	.bar { position: relative; height: 0.5rem; background: var(--line); border-radius: var(--radius); margin-top: 0.35rem; overflow: hidden; }
	.bar span { display: block; height: 100%; background: var(--accent); }
	.load.over .bar span { background: var(--danger); }
	.bar i { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--danger); }
	.estimate { font-style: italic; color: var(--hot-text); }
	.confirm { margin-top: 0.75rem; width: 100%; }
	/* Easy to hit on a phone (batch I-0): at least 32px. */
	@media (max-width: 600px) {
		.rest-in button, .bump button { min-width: 2rem; min-height: var(--ctl-sm); }
		button.x { min-width: 2rem; min-height: var(--ctl-sm); }
	}
	/* On a touch screen the row's main button and "more" are as tall as a thumb needs, and
	   narrow enough that most names stay on one line. */
	@media (pointer: coarse) {
		.main button, .more { min-width: 2.25rem; min-height: var(--ctl); }
		.bump button { min-height: var(--ctl); }
	}
</style>
