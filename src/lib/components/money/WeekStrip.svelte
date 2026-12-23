<script lang="ts">
	// "This week's money" (batch W-1; its own part from batch X-1). Each step is counted from
	// what's recorded and links to the screen where that work is done. Nothing is ticked by hand,
	// so a step can't say done when it isn't.
	import type { WeekStep } from '#lib/money.ts';

	let { steps }: { steps: WeekStep[] } = $props();
</script>

<ol class="steps">
	{#each steps as st, i (st.id)}
		<li class:done={st.count === 0} class:off={st.off}>
			<a href={st.href}>
				<span class="step-top"
					><span class="step-n">{i + 1}</span>
					{st.title}{#if st.off}<span class="step-done">Not set up</span>{:else if st.count}<span class="count">{st.id === 'cash' ? 'Due' : st.count}</span>{:else}<span class="step-done">Done</span>{/if}</span
				>
				<span class="small">{st.line}</span>
			</a>
		</li>
	{/each}
</ol>

<style>
	/* Four across; two by two on a narrow screen, so the month's totals aren't pushed off the first screenful. */
	.steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
	@media (max-width: 899px) {
		.steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	}
	.steps a { box-sizing: border-box; width: 100%; height: 100%; min-height: 2.75rem; text-align: left; display: flex; flex-direction: column; gap: 0.25rem; text-decoration: none; background: none; border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); padding: 0.6rem 0.7rem; }
	.steps a:hover { border-color: var(--muted); }
	.steps a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	.steps li.done a { color: var(--muted); }
	.step-top { font-weight: 600; display: flex; align-items: center; flex-wrap: wrap; gap: 0.2rem 0.35rem; }
	.step-done, .count { white-space: nowrap; }
	.step-n { display: inline-flex; align-items: center; justify-content: center; width: 1.4rem; height: 1.4rem; border: 1px solid var(--line); border-radius: 0.3rem; font-size: 0.75rem; font-weight: 500; }
	.step-done { margin-left: 0.35rem; font-size: 0.75rem; font-weight: 500; color: var(--muted); border: 1px solid var(--line); border-radius: 0.3rem; padding: 0 0.3rem; }
	.count { margin-left: 0.35rem; font-size: 0.75rem; font-weight: 600; background: var(--text); color: var(--bg); border-radius: 0.3rem; padding: 0 0.4rem; font-variant-numeric: tabular-nums; }
	.small { font-size: 0.85rem; color: var(--muted); }
</style>
