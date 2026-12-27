<script lang="ts">
	// Water today (batch L-1, Dave: "if I've had enough water today"). Tap + for each glass,
	// − for a mistake. On the Food screen and in the nightly review; the page provides
	// the ?/changeWater action. Your goal is set in Settings → Food.
	// Batch Z-3: one line: the words, the glasses, − and +.
	import { enhance } from '$app/forms';
	import { GLASS_ML, waterLine } from '#lib/food.ts';

	let { glasses, goal }: { glasses: number; goal: number } = $props();

	// Shown straight away while it saves; the fresh number replaces it.
	let shown = $state<number | null>(null);
	const now = $derived(shown ?? glasses);
	const step = (n: number) => () => {
		shown = Math.max(0, now + n);
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			shown = null;
		};
	};
</script>

<div class="water" class:met={now >= goal}>
	<span class="label" title="Water: {waterLine(now, goal)}">Water: {now} of {goal}{now >= goal ? ' ✓' : ''}</span>
	<span class="glasses" aria-hidden="true">
		{#each Array.from({ length: Math.max(goal, now) }, (_, i) => i) as i (i)}
			<span class="g" class:full={i < now}></span>
		{/each}
	</span>
	<form method="POST" action="?/changeWater" use:enhance={step(-1)}>
		<input type="hidden" name="step" value="-1" />
		<button class="b" disabled={now === 0} aria-label="One glass less">−</button>
	</form>
	<form method="POST" action="?/changeWater" use:enhance={step(1)}>
		<input type="hidden" name="step" value="1" />
		<button class="b plus" aria-label="One more glass ({GLASS_ML} mL)">+ glass</button>
	</form>
</div>

<style>
	.water { display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0; }
	.label { font-weight: 600; flex: none; }
	.met .label { color: var(--accent-text); }
	.glasses { display: flex; gap: 3px; flex: 1 1 0; min-width: 0; }
	.g { box-sizing: border-box; flex: 0 1 12px; min-width: 2px; height: 16px; border: 1px solid var(--accent); border-radius: 2px; }
	.g.full { background: var(--accent); }
	form { display: contents; }
	.b {
		flex: none; min-width: var(--ctl); padding: 0 0.7rem; cursor: pointer; white-space: nowrap;
		border-radius: var(--radius); border: 1px solid var(--line); background: none; color: var(--text);
	}
	.b.plus { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-text); }
	.b:disabled { opacity: 0.4; cursor: default; }
</style>
