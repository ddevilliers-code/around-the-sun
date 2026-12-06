<script lang="ts">
	// "Break it down" (batch L-1): ask the AI for 3–6 small steps for this task, tick the
	// ones you want, then "Add ticked steps" puts only those into To sort. Nothing is added
	// without your press. Uses a little AI (inside the monthly cap, logged as "break_down").
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';

	let { id, title, query = '', narrow = false, onclose }: { id: string; title: string; query?: string; narrow?: boolean; onclose: () => void } = $props();

	let busy = $state(false);
	let steps = $state<string[] | null>(null);
	let ticked = $state<Record<number, boolean>>({});
	let said = $state('');

	const ask: SubmitFunction = () => {
		busy = true;
		said = '';
		return async ({ result }) => {
			busy = false;
			const d = (result.type === 'success' || result.type === 'failure' ? result.data : null) as { steps?: string[] | null; message?: string } | null;
			if (result.type === 'success' && d?.steps) {
				steps = d.steps;
				ticked = Object.fromEntries(d.steps.map((_, i) => [i, true]));
			} else said = d?.message || 'Couldn’t get steps. Try again.';
		};
	};
	const add: SubmitFunction = () => {
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			await update({ reset: false });
			const d = (result.type === 'success' || result.type === 'failure' ? result.data : null) as { message?: string } | null;
			said = d?.message ?? '';
			if (result.type === 'success') steps = null;
		};
	};
</script>

<div class="break" class:narrow>
	{#if !steps}
		<form method="POST" action="?{query}/breakDown" use:enhance={ask}>
			<input type="hidden" name="id" value={id} />
			<input type="hidden" name="title" value={title} />
			<p class="hint">The AI suggests a few small steps for “{title}”. You pick which to add.</p>
			<div class="btns">
				<button disabled={busy}>{busy ? 'Thinking…' : 'Suggest steps'}</button>
				<button type="button" class="plain" onclick={onclose}>Close</button>
			</div>
		</form>
	{:else}
		<form method="POST" action="?{query}/addSteps" use:enhance={add}>
			<p class="hint">AI suggestions. Untick any you don’t want.</p>
			<ul>
				{#each steps as s, i (i)}
					<li>
						<label><input type="checkbox" name="step" value={s} bind:checked={ticked[i]} /> {s}</label>
					</li>
				{/each}
			</ul>
			<div class="btns">
				<button disabled={busy || !Object.values(ticked).some(Boolean)}>Add ticked steps</button>
				<button type="button" class="plain" onclick={() => (steps = null)}>Back</button>
			</div>
		</form>
	{/if}
	{#if said}<p class="hint said" role="status">{said}</p>{/if}
</div>

<style>
	.break { margin: 0.25rem 0 0.5rem 1.9rem; padding: 0.5rem; border: 1px dashed var(--line); border-radius: var(--radius); }
	.break.narrow { margin-left: 0; }
	.hint { font-size: 0.8rem; color: var(--muted); margin: 0 0 0.4rem; }
	.said { color: var(--text); margin-top: 0.4rem; }
	ul { list-style: none; margin: 0 0 0.5rem; padding: 0; display: grid; gap: 0.3rem; }
	label { display: flex; gap: 0.5rem; align-items: flex-start; font-size: 0.9rem; }
	input[type='checkbox'] { width: 20px; height: 20px; flex: none; }
	.btns { display: flex; gap: 0.5rem; flex-wrap: wrap; }
	button { font: inherit; font-size: 0.9rem; padding: 0.4rem 0.8rem; min-height: 32px; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	button:disabled { opacity: 0.5; cursor: default; }
</style>
