<script lang="ts">
	import { WEEKDAY_NAMES } from '#lib/recurrence.ts';
	import { enhance } from '$app/forms';
	import { addForm } from '#lib/forms.ts';
	import Fold from '#lib/components/Fold.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import HabitForm from '#lib/components/HabitForm.svelte';
	import Icon from '#lib/components/Icon.svelte';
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
	const isOn = (key: string, on: boolean) => flipped[key] ?? on;

	// Which habit has its edit box open (tap the pen).
	let editing = $state<string | null>(null);
	// Delete asks twice: which habit is showing the "for good?" question.
	let confirming = $state<string | null>(null);

	const routineLabel = (v: string) => data.routines.find((r) => r.value === v)?.label ?? v;
	const categoryName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? '';
</script>

<main>
	<h1>Habits</h1>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<Fold key="habits-your-habits" title="Your habits">
		{#if data.active.length === 0}
			<p class="small">None yet. Switch some on below, or add your own.</p>
		{/if}
		<ul>
			{#each data.active as h (h.id)}
				<li>
					<div class="line">
						<div class="text">
							<span class="name">{h.name}</span>
							<span class="meta">
								{routineLabel(h.routine)} · {h.schedule} · {categoryName(h.category_id)}{h.allowance_minutes ? ` · ${h.allowance_minutes} min` : ''}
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
							use:enhance={() => async ({ result, update }) => {
								await update({ reset: false });
								if (result.type === 'success') editing = null;
							}}
						>
							<input type="hidden" name="id" value={h.id} />
							<HabitForm categories={data.categories} routines={data.routines} goals={data.goals} habit={h} />
							<div class="buttons">
								<button>Save</button>
								<button formaction="?/active" name="on" value="false" class="plain">Switch off</button>
								<!-- Batch L-2 (Dave, 7 Dec): a bigger thing like a workout can be a repeating task instead. -->
								<button formaction="?/toTask" class="plain" onclick={(e) => { if (!confirm(`Make “${h.name}” a repeating task? It will show on its days to tick when done, and this habit switches off (its history is kept).`)) e.preventDefault(); }}>Make it a repeating task</button>
								<button type="button" class="plain" onclick={() => ((editing = null), (confirming = null))}>Close</button>
								<button type="button" class="plain danger" onclick={() => (confirming = h.id)} aria-expanded={confirming === h.id}>Delete habit…</button>
							</div>
						</form>
						{#if confirming === h.id}
							<form method="POST" action="?/delete" use:enhance={() => async ({ result, update }) => {
								await update({ reset: false });
								if (result.type === 'success') (editing = null), (confirming = null);
							}} class="confirm" role="group" aria-label="Delete {h.name} for good?">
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
		<p class="small">The % is the last 4 weeks: days done ÷ days it was due (for “times a week”, weeks the target was met). The squares are the last 4 weeks: filled = done; faint = not due.</p>
	</Fold>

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
					<li class="off">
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
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	ul { padding: 0; margin: 0; }
	li { list-style: none; padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
	.line { display: flex; align-items: center; gap: 0.5rem; }
	.text { flex: 1; min-width: 0; display: grid; }
	button.icon { display: grid; place-items: center; width: 2rem; height: 2rem; padding: 0; background: none; color: var(--muted); border-radius: var(--radius); }
	button.icon[aria-expanded='true'] { background: var(--line); color: var(--text); }
	.name { font-weight: 500; }
	.score { font-weight: 600; color: var(--accent-text); }
	.meta, .small { font-size: 0.85rem; color: var(--muted); }
	/* History: one square per day for 4 weeks, filled in the accent colour when done. */
	.history { display: grid; grid-template-columns: repeat(28, 1fr); gap: 2px; margin-top: 0.4rem; max-width: 26rem; }
	.cell { aspect-ratio: 1; border: 1px solid var(--line); }
	.cell.done { background: var(--accent); border-color: var(--accent); }
	.cell.missed { border-color: var(--muted); }
	.cell.today { border-color: var(--accent); }
	.cell.not-due, .cell.before { opacity: 0.3; }
	.confirm { margin-top: 0.6rem; padding: 0.6rem 0.75rem; border: 1px solid var(--danger); background: var(--danger-soft); }
	.confirm p { margin: 0 0 0.5rem; font-size: 0.9rem; }
	button.plain.danger { color: var(--danger); border-color: var(--danger); margin-left: auto; }
	button.danger-fill { background: var(--danger); color: var(--on-accent); }
	.edit { display: grid; gap: 0.6rem; margin-top: 0.5rem; }
	.buttons { display: flex; gap: 0.5rem; }
	button { font: inherit; padding: 0.45rem 0.9rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); font-size: 0.9rem; }
	.library li, li.off { display: flex; align-items: center; gap: 0.75rem; }
	li.off { justify-content: space-between; color: var(--muted); }
	.switch { width: 2.6rem; height: 1.5rem; border-radius: var(--radius); padding: 0.15rem; background: var(--line); display: flex; }
	.switch.on { background: var(--accent); justify-content: flex-end; }
	.knob { width: 1.2rem; height: 1.2rem; border-radius: 0; background: var(--bg); display: block; }
</style>
