<script lang="ts">
	import { enhance } from '$app/forms';
	import { shortDate } from '#lib/days.ts';
	import { duration } from '#lib/load-check.ts';
	import { formatMoney } from '#lib/invoices.ts';
	import type { PageProps } from './$types';
	import { keepForm, saveForm } from '#lib/forms.ts';
	import Fold from '#lib/components/Fold.svelte';
	import { daySoFarText } from '#lib/week-so-far.ts';

	let { data, form }: PageProps = $props();

	const maxMinutes = $derived(Math.max(1, ...data.balance.map((b) => b.minutes)));
	const maxDone = $derived(Math.max(1, ...data.balance.map((b) => b.completed)));
	// Areas used (or already rated) this week first; the rest folded (batch L-0).
	const shown = $derived(data.balance.filter((b) => b.used || b.rating !== null));
	const others = $derived(data.balance.filter((b) => !b.used && b.rating === null));
	const avg = (xs: (number | null)[]) => {
		const v = xs.filter((x): x is number => x !== null);
		return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '–';
	};
</script>

{#snippet row(b: (typeof data.balance)[number])}
	<li>
		<div class="name">{b.name}</div>
		<div class="bars">
			<span class="bar time" style="width: {(b.minutes / maxMinutes) * 100}%" title="{b.minutes} min timed"></span>
			<span class="bar done" style="width: {(b.completed / maxDone) * 100}%" title="{b.completed} finished"></span>
		</div>
		<div class="nums">{b.minutes ? duration(b.minutes) : '0 min'} · {b.completed} done</div>
		<div class="gut" role="group" aria-label="Gut feel for {b.name}">
			{#each [1, 2, 3, 4, 5] as n (n)}
				<label><input type="radio" name="r_{b.category_id}" value={n} checked={b.rating === n} /><span>{n}</span></label>
			{/each}
		</div>
	</li>
{/snippet}

<main>
	<h1>Weekly review</h1>
	<p class="mono">{shortDate(data.week.start).toUpperCase()} → {shortDate(data.week.end).toUpperCase()}{data.review?.done_at ? ' · DONE ✓' : ''}</p>
	{#if form?.message}<p class="note" role="status">{form.message}</p>{/if}

	<p class="health"><span class="mono">HEALTH</span> {data.health}</p>
	{#if data.vitamins.line}<p class="health"><span class="mono">FOOD</span> {data.vitamins.line} <span class="small">Not medical advice; based only on what was logged or planned.</span></p>{/if}
	{#if data.overdueInvoices.count}
		<p class="health"><span class="mono">INVOICES</span> <a href="/invoices">{data.overdueInvoices.count} invoice{data.overdueInvoices.count === 1 ? '' : 's'} overdue: {formatMoney(data.overdueInvoices.cents)}</a></p>
	{/if}

	<!-- Batch Q-1: the week so far, from what your days already recorded, so this review is a look-over. -->
	<Fold key="review-so-far" title="The week so far">
		<p class="small">Counted from what you already ticked, logged and checked in each day. Nothing to redo here.</p>
		<ul class="sofar">
			{#each data.soFar as d (d.day)}
				<li class:quiet={d.empty}><span class="mono">{shortDate(d.day).toUpperCase()}</span> {daySoFarText(d)}</li>
			{/each}
		</ul>
	</Fold>

	{#if data.monthly}
		<!-- Batch L-1: the monthly check (first weekly review of the month). -->
		<Fold key="review-monthly" title="Monthly check">
			<ul class="monthly">
				<li>{data.monthly.ai}</li>
				<li>{data.monthly.backup}</li>
				<li>{data.monthly.accounts}</li>
				<li>{data.monthly.updates}</li>
			</ul>
		</Fold>
	{/if}

	<Fold key="review-balance" title="Balance" keep>
		<p class="small">Time actually timed and things finished this week, per area of life. Then your gut feel: 1 = neglected, 5 = great.</p>
		<form method="POST" action="?/balance" use:enhance={saveForm}>
			<input type="hidden" name="week" value={data.week.start} />
			<ul class="balance">
				{#each shown as b (b.category_id)}{@render row(b)}{/each}
			</ul>
			{#if others.length}
				<!-- Batch L-0: areas with nothing this week are folded away (open to rate them anyway). -->
				<details class="others">
					<summary>Other areas, nothing this week ({others.length})</summary>
					<ul class="balance">
						{#each others as b (b.category_id)}{@render row(b)}{/each}
					</ul>
				</details>
			{/if}
			<p class="key"><span><i class="time"></i>TIME TIMED</span><span><i class="done"></i>FINISHED</span></p>
			<button>Save balance</button>
		</form>
	</Fold>

	{#if data.checkins.length}
		<Fold key="review-checkins" title="Check-ins this week">
			<p class="small">
				Mood {avg(data.checkins.map((c) => c.mood))} · Energy {avg(data.checkins.map((c) => c.energy))} · Sleep {avg(data.checkins.map((c) => (c.sleep_hours === null ? null : Number(c.sleep_hours))))} h ·
				Sleep quality {avg(data.checkins.map((c) => c.sleep_quality))} <span class="mono">({data.checkins.length} DAY{data.checkins.length === 1 ? '' : 'S'})</span>
			</p>
		</Fold>
	{/if}

	{#if data.duplicates.length}
		<Fold key="review-duplicates" title="Possible duplicates">
			{#each data.duplicates as d (d.key)}
				<div class="card">
					{#each d.items as t, i (t.id)}
						<div class="dup">
							<span>{t.title}</span>
							{#if i > 0}
								<form method="POST" action="?/removeDuplicate" use:enhance={keepForm}>
									<input type="hidden" name="id" value={t.id} /><button class="plain">Delete this one</button>
								</form>
							{/if}
						</div>
					{/each}
					<form method="POST" action="?/dismiss" use:enhance={keepForm}>
						<input type="hidden" name="kind" value="duplicate" /><input type="hidden" name="key" value={d.key} />
						<button class="plain">They’re different</button>
					</form>
				</div>
			{/each}
		</Fold>
	{/if}

	{#if data.patterns.length}
		<Fold key="review-habit-ideas" title="Make it a habit?">
			<p class="small">You’ve done these by hand 3+ times in 4 weeks. Nothing changes unless you say yes.</p>
			{#each data.patterns as p (p.key)}
				<div class="card row">
					<span class="grow">{p.title} <span class="mono">×{p.times}</span></span>
					<form method="POST" action="?/makeHabit" use:enhance={keepForm}>
						<input type="hidden" name="title" value={p.title} /><button>Make it a habit</button>
					</form>
					<form method="POST" action="?/dismiss" use:enhance={keepForm}>
						<input type="hidden" name="kind" value="habit_pattern" /><input type="hidden" name="key" value={p.key} />
						<button class="plain">No thanks</button>
					</form>
				</div>
			{/each}
		</Fold>
	{/if}

	{#if data.missed.length}
		<Fold key="review-missed-goals" title="Missed goals: why">
			{#each data.missed as g (g.id)}
				<div class="card">
					<strong>{g.title}</strong> <span class="mono">DUE {shortDate(g.due).toUpperCase()}{g.timesMissed > 1 ? ` · MISSED ${g.timesMissed}×` : ''}</span>
					<ul class="why">
						{#if g.unfinished.length}<li>{g.unfinished.length} linked task{g.unfinished.length === 1 ? '' : 's'} not finished: {g.unfinished.join(', ')}</li>{/if}
						{#if g.postponed.length}<li>Open for 2+ weeks: {g.postponed.join(', ')}</li>{/if}
						{#if g.habitsOff.length}<li>Linked habits switched off: {g.habitsOff.join(', ')}</li>{/if}
						{#if !g.unfinished.length && !g.habitsOff.length}<li>Nothing was linked to it, so there’s nothing to learn from yet.</li>{/if}
					</ul>
				</div>
			{/each}
		</Fold>
	{/if}

	<Fold key="review-finish" title="Finish the week" keep>
		<form method="POST" action="?/finish" use:enhance={saveForm} class="finish">
			<input type="hidden" name="week" value={data.week.start} />
			<label>Weight (kg, optional) <input type="number" name="weight_kg" step="0.1" min="20" max="400" value={data.review?.weight_kg ?? ''} /></label>
			<label>A note to yourself (optional) <textarea name="note" rows="2" maxlength="1000">{data.review?.note ?? ''}</textarea></label>
			<button>Week reviewed</button>
		</form>
	</Fold>
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.25rem 1rem; }
	h1 { margin-bottom: 0.2rem; }
	main > :global(.fold) { margin-top: 1.5rem; }
	.mono { font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); letter-spacing: 0.06em; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.health { font-size: 0.85rem; border: 1px solid var(--line); background: var(--panel); padding: 0.5rem 0.75rem; }
	.note { background: var(--panel); border: 1px solid var(--line); padding: 0.6rem 0.9rem; }
	ul { list-style: none; padding: 0; margin: 0; }
	.others { margin: 0.5rem 0; }
	.others summary { cursor: pointer; color: var(--muted); font-size: 0.85rem; padding: 0.4rem 0; }
	.balance li { display: grid; grid-template-columns: 6.5rem 1fr auto; grid-template-areas: 'name bars nums' 'gut gut gut'; gap: 0.3rem 0.6rem; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.name { grid-area: name; font-size: 0.9rem; }
	.bars { grid-area: bars; display: grid; gap: 3px; }
	.bar { display: block; height: 6px; min-width: 1px; }
	.bar.time { background: var(--accent); }
	.bar.done { background: var(--hot); }
	.nums { grid-area: nums; font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); }
	.gut { grid-area: gut; display: flex; gap: 0.3rem; }
	.gut input { position: absolute; opacity: 0; width: 0; height: 0; }
	.gut span { display: grid; place-items: center; width: 1.9rem; height: 1.6rem; border: 1px solid var(--line); font-family: var(--font-mono); font-size: 0.75rem; cursor: pointer; }
	.gut input:checked + span { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	.gut input:focus-visible + span { outline: 2px solid var(--accent); }
	.key { display: flex; gap: 1rem; font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); }
	.key span { display: flex; align-items: center; gap: 0.3rem; }
	.key i { width: 10px; height: 6px; display: inline-block; }
	.key i.time { background: var(--accent); }
	.key i.done { background: var(--hot); }
	.card { border: 1px solid var(--line); background: var(--panel); padding: 0.6rem 0.75rem; margin-bottom: 0.5rem; display: grid; gap: 0.4rem; }
	.card.row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
	.grow { flex: 1; }
	.dup { display: flex; justify-content: space-between; gap: 0.5rem; align-items: center; }
	.why { font-size: 0.85rem; color: var(--muted); }
	.why li { padding: 0.15rem 0; }
	.monthly { font-size: 0.85rem; border: 1px solid var(--line); background: var(--panel); padding: 0.5rem 0.75rem; }
	.monthly li { padding: 0.2rem 0 0.2rem 1.1rem; position: relative; }
	.monthly li::before { content: '☐'; position: absolute; left: 0; color: var(--muted); }
	.finish { display: grid; gap: 0.6rem; }
	label { display: grid; gap: 0.25rem; font-size: 0.8rem; color: var(--muted); }
	input[type='number'], textarea { font: inherit; font-size: 0.95rem; padding: 0.45rem 0.55rem; border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); }
	button { font: inherit; font-size: 0.85rem; padding: 0.45rem 0.85rem; border: none; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); cursor: pointer; margin-top: 0.5rem; }
	button.plain { background: none; color: var(--text); border: 1px solid var(--line); margin-top: 0; }
	.card button { margin-top: 0; }
	.sofar { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
	.sofar .mono { display: inline-block; min-width: 6.5rem; }
	.sofar .quiet { color: var(--muted); }
</style>
