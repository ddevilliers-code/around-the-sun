<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	import { WEEKDAY_NAMES } from '#lib/recurrence.ts';
	import { enhance } from '$app/forms';
	import { addForm } from '#lib/forms.ts';
	import Fold from '#lib/components/Fold.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import HabitForm from '#lib/components/HabitForm.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { tick } from 'svelte';
	import { flip as slide } from 'svelte/animate';
	import type { SubmitFunction } from '$app/forms';
	import { dragHandle } from '#lib/drag-order.ts';
	import { moveItem } from '#lib/dump-sort.ts';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Switches flip straight away while they save.
	let flipped = $state<Record<string, boolean>>({});
	const flip = (key: string, on: boolean) => () => {
		flipped[key] = on;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			try {
				await update({ reset: false });
			} finally {
				delete flipped[key];
			}
		};
	};
	const addFormKeep: SubmitFunction = () => async ({ update }) => update({ reset: false });
	const isOn = (key: string, on: boolean) => flipped[key] ?? on;

	// Which habit has its edit box open (tap the pen).
	let editing = $state<string | null>(null);
	// Delete asks twice: which habit is showing the "for good?" question.
	let confirming = $state<string | null>(null);

	// When a save or delete finishes, close only that habit's box. It used to close any open
	// box, so tapping Edit on the next habit while one was being deleted needed a second tap.
	const closeOnly = (id: string): SubmitFunction => () => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type !== 'success') return;
		if (editing === id) editing = null;
		if (confirming === id) confirming = null;
	};

	// Batch T-1: your own order inside each routine. While dragging (or saving): that routine's
	// habit ids in the new order. Saved through a hidden form, like the day's tasks on Plan.
	type H = (typeof data.active)[number];
	let order = $state<{ routine: string; ids: string[] } | null>(null);
	let dragging = $state<string | null>(null);
	const inRoutine = (v: string): H[] => {
		const list = data.active.filter((h) => h.routine === v);
		const ids = order?.routine === v ? order.ids : null;
		return ids ? [...list].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : list;
	};
	const groups = $derived(data.routines.map((r) => ({ ...r, habits: inRoutine(r.value) })).filter((r) => r.habits.length));
	let orderForm = $state<HTMLFormElement>();
	async function saveOrder() {
		await tick();
		orderForm?.requestSubmit();
	}
	const savedOrder: SubmitFunction = () => async ({ update }) => {
		await update({ reset: false });
		if (!dragging) order = null;
	};
	const idsOf = (v: string) => inRoutine(v).map((h) => h.id);
	const drag = (h: H) => ({
		id: h.id,
		onstart: (id: string) => {
			dragging = id;
			order = { routine: h.routine, ids: idsOf(h.routine) };
		},
		onover: (over: string) => {
			if (!order || !dragging) return;
			const to = order.ids.indexOf(over);
			if (to !== -1) order.ids = moveItem(order.ids, order.ids.indexOf(dragging), to);
		},
		ondrop: () => {
			const before = data.active.filter((x) => x.routine === h.routine).map((x) => x.id).join();
			dragging = null;
			if (order && order.ids.join() !== before) saveOrder();
			else order = null;
		}
	});
	function keyMove(e: KeyboardEvent, h: H) {
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault();
		const ids = idsOf(h.routine);
		const from = ids.indexOf(h.id);
		const to = from + (e.key === 'ArrowUp' ? -1 : 1);
		if (to < 0 || to >= ids.length) return;
		order = { routine: h.routine, ids: moveItem(ids, from, to) };
		saveOrder();
	}

	// Skip a routine or a day (batch T-1).
	let skipDay = $state('');
	let skipWhich = $state('all');
	const pickedDay = $derived(skipDay || data.today);
	const dayName = (d: string) => `${shortDate(d)}${d === data.today ? ' (today)' : ''}`;

	const routineLabel = (v: string) => data.routines.find((r) => r.value === v)?.label ?? v;
	const categoryName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? '';
</script>

<!-- Batch Z-3: your habits on the left, everything you do to them beside it on a PC. -->
<main class="page">
	<PageHead title="Habits" />
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<div class="areas lead-left">
	<div>
	<Fold key="habits-your-habits" title="Your habits" note={data.active.length ? `// ${data.active.length} on` : ''}>
		{#if data.active.length === 0}
			<p class="small">None yet. Switch some on below, or add your own.</p>
		{/if}
		<form method="POST" action="?/reorder" use:enhance={savedOrder} bind:this={orderForm} hidden>
			<input type="hidden" name="routine" value={order?.routine ?? ''} />
			{#each order?.ids ?? [] as id (id)}<input type="hidden" name="ids" value={id} />{/each}
		</form>
		{#each groups as g (g.value)}
		<h3>{g.label}</h3>
		<ul>
			{#each g.habits as h (h.id)}
				<li data-order-id={h.id} data-hit={h.id} class:dragging={dragging === h.id} animate:slide={{ duration: 120 }}>
					<div class="line">
						<button type="button" class="handle hit" use:dragHandle={drag(h)} onkeydown={(e) => keyMove(e, h)} title="Drag to put in order (or use the arrow keys)" aria-label="Move up or down: {h.name}">⠿</button>
						<div class="text">
							<span class="name">{h.name}</span>
							<span class="meta">
								{h.schedule} · {categoryName(h.category_id)}{h.allowance_minutes ? ` · ${h.allowance_minutes} min` : ''}
							</span>
						</div>
						<span class="score">{h.consistency === null ? '–' : `${h.consistency}%`}</span>
						<button type="button" class="icon" title="Edit" aria-label="Edit: {h.name}" aria-expanded={editing === h.id} onclick={() => (editing = editing === h.id ? null : h.id)}><Icon name="pen" /></button>
					</div>
					<div class="history" role="img" aria-label="Last 4 weeks of {h.name}">
						{#each h.history as d (d.day)}
							<span class="cell {d.state}" title="{d.day}: {d.state.replace('-', ' ')}"></span>
						{/each}
					</div>
					{#if editing === h.id}
						<form
							method="POST"
							action="?/update"
							class="edit"
							use:enhance={closeOnly(h.id)}
						>
							<input type="hidden" name="id" value={h.id} />
							<HabitForm categories={data.categories} routines={data.routines} goals={data.goals} habit={h} />
							<div class="buttons">
								<button class="lead">Save</button>
								<button formaction="?/active" name="on" value="false" class="plain">Switch off</button>
								<!-- Batch L-2 (Dave, 7 Dec): a bigger thing like a workout can be a repeating task instead. -->
								<button formaction="?/toTask" class="plain" onclick={(e) => { if (!confirm(`Make “${h.name}” a repeating task? It will show on its days to tick when done, and this habit switches off (its history is kept).`)) e.preventDefault(); }}>Make it a repeating task</button>
								<button type="button" class="plain" onclick={() => ((editing = null), (confirming = null))}>Close</button>
								<button type="button" class="plain danger" onclick={() => (confirming = h.id)} aria-expanded={confirming === h.id}>Delete habit…</button>
							</div>
						</form>
						{#if confirming === h.id}
							<form method="POST" action="?/delete" use:enhance={closeOnly(h.id)} class="confirm" role="group" aria-label="Delete {h.name} for good?">
								<input type="hidden" name="id" value={h.id} />
								<input type="hidden" name="confirm_name" value={h.name} />
								<p>Delete <strong>{h.name}</strong> and all its history for good? This can’t be undone. (Switch off keeps it instead.)</p>
								<div class="buttons">
									<button class="danger-fill">Yes, delete</button>
									<button type="button" class="plain" onclick={() => (confirming = null)}>Cancel</button>
								</div>
							</form>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
		{/each}
		{#if data.active.length}
			<p class="small">Drag ⠿ to put them in your order; Today and Plan follow it. Anything below a habit with a set time, like the gym, comes after it in your day.</p>
		{/if}
		<p class="small">The % is the last 4 weeks: days done ÷ days it was due (for “times a week”, weeks the target was met). The squares are the last 4 weeks: filled = done; teal with a dash = skipped (left out of the %); faint = not due.</p>
	</Fold>

	</div>
	<div>
	{#if data.active.length}
		<!-- Batch T-1: a night off isn't a failure. A week back (you forgot to say) or ahead (a weekend off). -->
		<Fold key="habits-skip" title="Skip a routine or a day">
			<p class="small">For a night off or a free weekend. Skipped habits don’t count against you. Anything already ticked stays ticked.</p>
			<form method="POST" action="?/routineSkip" class="skip-form" use:enhance={addFormKeep}>
				<label>Day
					<select name="day" value={pickedDay} onchange={(e) => (skipDay = e.currentTarget.value)}>
						{#each data.skipDays as d (d.day)}<option value={d.day}>{dayName(d.day)}{d.skipped ? ` · ${d.skipped} skipped` : ''}</option>{/each}
					</select>
				</label>
				<label>What
					<select name="which" bind:value={skipWhich}>
						<option value="all">The whole day</option>
						{#each data.routines as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
					</select>
				</label>
				<div class="buttons">
					<button>Skip</button>
					{#if data.skipDays.find((d) => d.day === pickedDay)?.skipped}<button formaction="?/habitUnskip" class="plain">Unskip</button>{/if}
				</div>
			</form>
		</Fold>
	{/if}

	<!-- Batch Q-1: the workout log moved to its own tab. -->
	<p class="small">Your workout log and weekly targets are now in <a href="/life/workout">Workout</a>.</p>

	<Fold key="habits-starter-habits" title="Starter habits">
		<p class="small">Switch on any you want. You can change them afterwards.</p>
		<ul class="library">
			{#each data.library as item (item.key)}
				{@const on = isOn(item.key, item.on)}
				<li>
					<form method="POST" action="?/library" use:enhance={flip(item.key, !on)}>
						<input type="hidden" name="key" value={item.key} />
						<input type="hidden" name="on" value={String(!on)} />
						<button class="switch" class:on role="switch" aria-checked={on} aria-label="{on ? 'Switch off' : 'Switch on'}: {item.name}">
							<span class="knob"></span>
						</button>
					</form>
					<span>{item.name} <span class="small">· {item.at && item.days?.length === 1 ? `${WEEKDAY_NAMES[item.days[0] - 1]} ${item.at}, ${item.allowance} min (change it after)` : routineLabel(item.routine)}{item.yours ? ' · yours' : ''}</span></span>
				</li>
			{/each}
		</ul>
	</Fold>

	<Fold key="habits-add-your-own" title="Add your own">
		<form method="POST" action="?/add" class="edit" use:enhance={addForm}>
			<HabitForm categories={data.categories} routines={data.routines} goals={data.goals} />
			<div class="buttons"><button>Add habit</button></div>
		</form>
	</Fold>

	{#if data.inactive.length}
		<Fold key="habits-switched-off" title="Switched off">
			<ul>
				{#each data.inactive as h (h.id)}
					<li class="off" data-hit={h.id}>
						<span>{h.name}</span>
						<form method="POST" action="?/active" use:enhance={addForm}>
							<input type="hidden" name="id" value={h.id} />
							<input type="hidden" name="on" value="true" />
							<button class="plain">Switch back on</button>
						</form>
					</li>
				{/each}
			</ul>
		</Fold>
	{/if}
	</div>
	</div>
</main>

<style>
	ul { padding: 0; margin: 0; }
	li { list-style: none; padding: 0.4rem 0; border-bottom: 1px solid var(--line); }
	h3 { font-family: var(--font-mono); font-size: var(--t-label); letter-spacing: 0.12em; text-transform: uppercase; margin: 0.7rem 0 0; color: var(--muted); }
	li.dragging { outline: 2px solid var(--accent); position: relative; z-index: 1; }
	button.handle { flex: none; min-height: var(--ctl-sm); padding: 0.2rem 0.3rem; border: none; background: none; color: var(--muted); cursor: grab; }
	.skip-form { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
	.skip-form label { display: grid; gap: 0.2rem; font-size: var(--t-body); }
	.line { display: flex; align-items: center; gap: 0.5rem; }
	.text { flex: 1; min-width: 0; display: grid; }
	button.icon { display: grid; place-items: center; width: var(--ctl-sm); height: var(--ctl-sm); min-height: 0; padding: 0; border: none; background: none; color: var(--muted); border-radius: var(--radius); }
	button.icon[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.name { font-weight: 500; }
	.score { font-weight: 600; color: var(--accent-text); }
	.meta, .small { font-size: var(--t-body); color: var(--muted); }
	/* History: one square per day for 4 weeks, filled in the accent colour when done. */
	.history { display: grid; grid-template-columns: repeat(28, 1fr); gap: 2px; margin-top: 0.4rem; max-width: 26rem; }
	/* Batch Z-3: on a wide screen the four weeks sit on the habit's own line, so a habit is one row. */
	@media (min-width: 1250px) {
		li[data-order-id] { display: grid; grid-template-columns: minmax(0, 1fr) 17rem; align-items: center; gap: 0 0.75rem; }
		li[data-order-id] > :global(form) { grid-column: 1 / -1; }
		.history { margin-top: 0; width: 100%; }
	}
	.cell { aspect-ratio: 1; border: 1px solid var(--line); }
	.cell.done { background: var(--accent); border-color: var(--accent); }
	.cell.skipped { border-color: var(--skip); background: linear-gradient(var(--skip), var(--skip)) center / 60% 2px no-repeat, color-mix(in srgb, var(--skip) 25%, transparent); }
	.cell.missed { border-color: var(--muted); }
	.cell.today { border-color: var(--accent); }
	.cell.not-due, .cell.before { opacity: 0.3; }
	.confirm { margin-top: 0.6rem; padding: 0.6rem 0.75rem; border: 1px solid var(--danger); background: var(--danger-soft); }
	.confirm p { margin: 0 0 0.5rem; font-size: var(--t-body); }
	button.plain.danger { color: var(--danger); border-color: var(--danger); margin-left: auto; }
	button.danger-fill { border-color: var(--danger); background: var(--danger); color: var(--on-accent); }
	.edit { display: grid; gap: 0.6rem; margin-top: 0.5rem; }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.library li, li.off { display: flex; align-items: center; gap: 0.75rem; }
	li.off { justify-content: space-between; color: var(--muted); }
	.switch { width: 2.6rem; height: 1.5rem; border-radius: var(--radius); min-height: 0; padding: 0.15rem; border: 1px solid var(--line); background: var(--line); display: flex; }
	.switch.on { border-color: var(--pick-line); background: var(--pick-bg); justify-content: flex-end; }
	.knob { width: 1.2rem; height: 1.2rem; border-radius: 0; background: var(--bg); display: block; }
	/* An on/off switch that is on is lit: its knob takes the accent, its track a soft wash of it. */
	.switch.on .knob { background: var(--accent); box-shadow: 0 0 var(--lit) var(--accent); }
</style>
