<script lang="ts">
	// Batch O-3: Capture. One box, the mic, and only what still needs you.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { keepForm } from '#lib/forms.ts';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import SortRow from '#lib/components/SortRow.svelte';
	import VoiceDump, { type AppliedResult, type EditsResult, type VoiceResult } from '#lib/components/VoiceDump.svelte';

	let { data, form } = $props();

	let mode = $state<'' | 'voice' | 'paste'>('');
	const voiceResult = $derived(form && 'voice' in form ? (form.voice as VoiceResult | null) : null);
	const editsResult = $derived(form && 'edits' in form ? (form.edits as EditsResult | null) : null);
	const appliedResult = $derived(form && 'applied' in form ? (form.applied as AppliedResult | null) : null);

	// Quick add: shows straight away, greyed out until saved; the box stays ready for the next one.
	let saving = $state<string[]>([]);
	const capture: SubmitFunction = ({ formData, formElement }) => {
		const title = String(formData.get('title') ?? '').trim();
		if (title) saving = [...saving, title];
		formElement.reset();
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				saving = saving.filter((t) => t !== title);
			}
		};
	};
</script>

<svelte:head><title>Capture · Around the Sun</title></svelte:head>

<main>
	<h1>Capture</h1>
	<p class="lead">Get it out of your head. Sort it after.</p>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	<form method="POST" action="?/capture" class="box" use:enhance={capture}>
		<input name="title" placeholder="What's on your mind?" maxlength="200" autocomplete="off" required aria-label="New item" />
		<button>Add</button>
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

	<section aria-label="To sort">
		<div class="sum" class:clear={!data.summary.total}>
			<p role="status"><strong>{data.summary.text}</strong></p>
			{#if data.summary.suggested}
				<form method="POST" action="?/acceptAll" use:enhance={keepForm}><button class="go">Accept {data.summary.suggested} suggestion{data.summary.suggested === 1 ? '' : 's'}</button></form>
			{/if}
		</div>
		<ul>
			{#each saving as title, i (i)}
				<li class="saving">{title} <span class="small">saving…</span></li>
			{/each}
			{#each data.unsorted as t (t.id)}
				<SortRow task={t} categories={data.categories} used={data.used} bumpTo="today" goals={data.goals} />
			{/each}
		</ul>
		<p class="small">Sorted things wait in the backlog ({data.backlogCount}). Pick this week's on the <a href="/week">week board</a>, or see everything on <a href="/plan">Tasks</a>.</p>
	</section>
</main>

<style>
	main { max-width: 44rem; margin: 0 auto; padding: 0 1.25rem; }
	.lead { margin: -0.25rem 0 1rem; color: var(--muted); }
	.small { font-size: 0.8rem; color: var(--muted); }
	.box { display: flex; gap: 0.5rem; }
	.box input {
		flex: 1; min-width: 0; min-height: 3.25rem; padding: 0 0.9rem; font: inherit; font-size: 1.05rem;
		color: var(--text); background: var(--panel); border: 1px solid var(--accent); border-radius: var(--radius);
	}
	.box input:focus-visible { outline: 2px solid var(--accent); box-shadow: 0 0 var(--lit) -2px var(--accent); }
	.box button, .go { min-height: 3.25rem; padding: 0 1.2rem; font: inherit; font-weight: 700; cursor: pointer; border: none; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); }
	.go { min-height: 2.6rem; font-size: 0.85rem; }
	.ways { display: flex; gap: 0.5rem; margin: 0.6rem 0 1rem; }
	.ways button { min-height: 2.6rem; padding: 0 0.9rem; font: inherit; font-size: 0.85rem; cursor: pointer; color: var(--text); background: none; border: 1px solid var(--line); border-radius: var(--radius); }
	.ways button.on { border-color: var(--accent); color: var(--accent-text); }
	.panel { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.8rem; margin-bottom: 1rem; background: var(--panel); }
	.sum { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin: 0.5rem 0; padding: 0.6rem 0.8rem; border: 1px solid var(--hot); border-radius: var(--radius); }
	.sum.clear { border-color: var(--accent); }
	.sum p { margin: 0; }
	ul { list-style: none; margin: 0; padding: 0; }
	.saving { color: var(--muted); padding: 0.4rem 0; }
</style>
