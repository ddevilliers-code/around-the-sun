<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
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

<!-- Batch Z-3: the ladder's steps as cards side by side on a PC, the biggest first. -->
<main class="page">
	<PageHead title="Goals" />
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
	<div class="ladder">
	{#each filled as l (l.value)}
		<Fold key={`goals-${l.value}`} title={l.label} note={String(l.goals.length)} keep>
			<ul>
				{#each l.goals as g (g.id)}
					<GoalCard goal={g} today={data.today} categories={data.categories} levels={data.levels} parents={data.parents} onreach={celebrate} />
				{/each}
			</ul>
		</Fold>
	{/each}
	</div>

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
	ul { padding: 0; margin: 0; }
	.small { font-size: var(--t-body); color: var(--muted); }
	.add { margin: 0.5rem 0 1rem; }
	.add summary, .history summary { cursor: pointer; color: var(--text); font-weight: 600; }
	.form { display: grid; gap: 0.6rem; margin-top: 0.6rem; max-width: var(--page); }
	.form > button { justify-self: start; }
	.ladder { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(21rem, 100%), 1fr)); gap: 0 var(--gap-3); align-items: start; }
	.history { margin-top: 1.5rem; }
	.history li { list-style: none; padding: 0.35rem 0; }
	.celebrate { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 10; }
	.celebrate span {
		position: absolute; bottom: -2rem; left: calc(5% + var(--i) * 6.5%); font-size: var(--t-title);
		animation: rise 2s ease-out forwards; animation-delay: calc(var(--i) * 40ms);
	}
	@keyframes rise {
		to { transform: translateY(-75vh) rotate(25deg); opacity: 0; }
	}
	@media (prefers-reduced-motion: reduce) {
		.celebrate span { animation: none; display: none; }
	}
</style>
