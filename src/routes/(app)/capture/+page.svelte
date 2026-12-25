<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	// Batch O-3: Capture. One box, the mic, and only what still needs you.
	// Batch Z-2 (24 Dec 2026): on a PC the box sits beside To sort, so you type on the left and
	// sort on the right without scrolling. To sort is a card that folds, its rows are calm, and
	// the screen ends with one next step. A task added from Today's one line waits here too.
	import { enhance } from '$app/forms';
	import { addLine, keepForm } from '#lib/forms.ts';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import SortRow from '#lib/components/SortRow.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import NextStep from '#lib/components/NextStep.svelte';
	import VoiceDump, { type AppliedResult, type EditsResult, type VoiceResult } from '#lib/components/VoiceDump.svelte';

	let { data, form } = $props();

	let mode = $state<'' | 'voice' | 'paste'>('');
	const voiceResult = $derived(form && 'voice' in form ? (form.voice as VoiceResult | null) : null);
	const editsResult = $derived(form && 'edits' in form ? (form.edits as EditsResult | null) : null);
	const appliedResult = $derived(form && 'applied' in form ? (form.applied as AppliedResult | null) : null);

	// Quick add: shows straight away, greyed out until saved; the box stays ready for the next one.
	let saving = $state<string[]>([]);
	const capture = addLine({
		start: (title) => (saving = [...saving, title]),
		end: (title) => (saving = saving.filter((t) => t !== title))
	});
</script>

<svelte:head><title>Capture · Around the Sun</title></svelte:head>

<main class="page">
	<PageHead title="Capture" sub="Get it out of your head. Sort it after." />
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<div class="desk">
		<section class="add" aria-label="Add">
			<form method="POST" action="?/capture" class="box" use:enhance={capture}>
				<input name="title" placeholder="What's on your mind?" maxlength="200" autocomplete="off" required aria-label="New item" />
				<button class="go lg">Add</button>
			</form>
			<div class="ways" role="group" aria-label="Other ways to add">
				<button type="button" class:on={mode === 'voice'} aria-pressed={mode === 'voice'} onclick={() => (mode = mode === 'voice' ? '' : 'voice')}>Talk it out</button>
				<button type="button" class:on={mode === 'paste'} aria-pressed={mode === 'paste'} onclick={() => (mode = mode === 'paste' ? '' : 'paste')}>Paste a list</button>
			</div>
			{#if mode}
				<div class="panel">
					{#key mode}
						<VoiceDump ai={data.ai} result={voiceResult} edits={editsResult} applied={appliedResult} only={mode} />
					{/key}
				</div>
			{/if}
		</section>

		<section id="to-sort" aria-label="To sort">
			<Fold key="capture-sort" title="To sort" note={data.summary.total ? String(data.summary.total) : ''} keep>
				<div class="sum" class:clear={!data.summary.total}>
					<p role="status"><strong>{data.summary.text}</strong></p>
					{#if data.summary.suggested}
						<form method="POST" action="?/acceptAll" use:enhance={keepForm}><button class="lead">Accept {data.summary.suggested} suggestion{data.summary.suggested === 1 ? '' : 's'}</button></form>
					{/if}
				</div>
				<ul>
					{#each saving as title, i (i)}
						<li class="saving">{title} <span class="small">saving…</span></li>
					{/each}
					{#each data.unsorted as t (t.id)}
						<SortRow task={t} categories={data.categories} used={data.used} bumpTo="today" goals={data.goals} onToday={t.planned_for === data.today} />
					{/each}
				</ul>
				<p class="small">Sorted things wait in the backlog ({data.backlogCount}).</p>
			</Fold>
		</section>
	</div>

	<!-- One next step: sort what is new; once that is clear, pick this week's. -->
	{#if data.summary.total}
		<NextStep title="Sort the {data.summary.total} new one{data.summary.total === 1 ? '' : 's'}" note="a rank and a category each" href="#to-sort" />
	{:else}
		<NextStep title="Pick this week’s" note="{data.backlogCount} sorted and waiting in the backlog" href="/week" />
	{/if}
</main>

<style>
	.small { font-size: var(--t-small); color: var(--muted); }
	.box { display: flex; gap: 0.5rem; }
	.box input {
		flex: 1; min-width: 0; min-height: var(--ctl-lg); padding: 0 0.9rem; font: inherit; font-size: var(--t-head);
		color: var(--text); background: var(--panel); border: 1px solid var(--accent); border-radius: var(--radius);
	}
	.box input:focus-visible { outline: 2px solid var(--accent); box-shadow: 0 0 var(--lit) -2px var(--accent); }
	.ways { display: flex; gap: 0.5rem; margin: 0.6rem 0 0; }
	.panel { border-top: 1px solid var(--line); padding: 0.8rem 0 0; margin-top: 0.8rem; }
	/* The box beside To sort on a PC; one under the other on a phone. */
	.desk { display: grid; gap: var(--gap-3); align-items: start; margin-top: var(--gap-3); }
	@media (min-width: 900px) { .desk { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); } }
	.add { min-width: 0; padding: 0.8rem 1rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	#to-sort { min-width: 0; scroll-margin-top: 4.5rem; }
	.desk :global(.fold) { margin-top: 0; }
	.sum { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin: 0.25rem 0 0.5rem; padding: 0.45rem 0.7rem; border: 1px solid var(--hot); border-radius: var(--radius); font-size: var(--t-body); }
	.sum.clear { border-color: var(--accent); }
	.sum p { margin: 0; }
	ul { list-style: none; margin: 0; padding: 0; }
	.saving { color: var(--muted); padding: 0.4rem 0; }
</style>
