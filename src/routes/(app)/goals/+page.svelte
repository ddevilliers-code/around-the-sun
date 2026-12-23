<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import GoalCard from '#lib/components/GoalCard.svelte';
	import GoalForm from '#lib/components/GoalForm.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import { shortDate } from '#lib/days.ts';
	import { levelLabel } from '#lib/goals.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// A small, calm celebration when a goal is reached.
	let celebrating = $state(false);
	function celebrate() {
		celebrating = true;
		setTimeout(() => (celebrating = false), 2200);
	}

	let addOpen = $state(false);
	const add: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: result.type === 'success' });
		if (result.type === 'success') addOpen = false;
	};
	const filled = $derived(data.levels.filter((l) => l.goals.length));
</script>

<main>
	<h1>Goals</h1>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />

	{#if celebrating}
		<div class="celebrate" aria-hidden="true">
			{#each Array(14) as _, i (i)}<span style="--i: {i}">{['🎉', '✨', '🌞', '🐸'][i % 4]}</span>{/each}
		</div>
	{/if}

	<details class="add" bind:open={addOpen}>
		<summary>+ Add a goal</summary>
		<form method="POST" action="?/add" use:enhance={add} class="form">
			<GoalForm categories={data.categories} levels={data.levels} parents={data.parents} />
			<button>Add goal</button>
		</form>
	</details>

	{#if filled.length === 0}
		<p class="small">No goals yet. Start with something small for this week or month. Bigger goals can come later, and smaller ones can sit under them.</p>
	{/if}

	<!-- The ladder: big goals at the top, tomorrow at the bottom. You build upward. -->
	{#each filled as l (l.value)}
		<Fold key={`goals-${l.value}`} title={l.label} keep>
			<ul>
				{#each l.goals as g (g.id)}
					<GoalCard goal={g} today={data.today} categories={data.categories} levels={data.levels} parents={data.parents} onreach={celebrate} />
				{/each}
			</ul>
		</Fold>
	{/each}

	{#if data.achievements.length}
		<details class="history">
			<summary>Achievements ({data.achievements.length})</summary>
			<ul>
				{#each data.achievements as g (g.id)}
					<li data-hit={g.id}>🏆 {g.title} <span class="small">· {levelLabel(g.level)} · reached {shortDate((g.achieved_at ?? '').slice(0, 10))}</span></li>
				{/each}
			</ul>
		</details>
	{/if}
	{#if data.letGo.length}
		<details class="history">
			<summary>Let go ({data.letGo.length})</summary>
			<ul>
				{#each data.letGo as g (g.id)}
					<li data-hit={g.id}>{g.title} <span class="small">· {levelLabel(g.level)}</span></li>
				{/each}
			</ul>
		</details>
	{/if}
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem; }
	main :global(.fold > .head h2) { font-size: 1rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; margin: 0 0 0.25rem; border-bottom: 2px solid var(--line); padding-bottom: 0.25rem; }
	ul { padding: 0; margin: 0; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.add { margin: 0.5rem 0 1rem; }
	.add summary, .history summary { cursor: pointer; color: var(--text); font-weight: 600; }
	.form { display: grid; gap: 0.6rem; margin-top: 0.6rem; }
	.form button { font: inherit; padding: 0.5rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	.history { margin-top: 1.5rem; }
	.history li { list-style: none; padding: 0.35rem 0; }
	.celebrate { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 10; }
	.celebrate span {
		position: absolute; bottom: -2rem; left: calc(5% + var(--i) * 6.5%); font-size: 1.6rem;
		animation: rise 2s ease-out forwards; animation-delay: calc(var(--i) * 40ms);
	}
	@keyframes rise {
		to { transform: translateY(-75vh) rotate(25deg); opacity: 0; }
	}
	@media (prefers-reduced-motion: reduce) {
		.celebrate span { animation: none; display: none; }
	}
</style>
