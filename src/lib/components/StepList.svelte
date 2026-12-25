<script lang="ts">
	// Batch Z-2: the steps of a guided screen (the nightly and weekly reviews), listed beside
	// them on a PC. Each line says where that step stands, and pressing one opens that step. The
	// step you are on is lit, bold, and says so to a screen reader (never colour alone).
	interface Step {
		key: string;
		label: string;
		/** A few words on where it stands ("2 of 5", "3 to go"). */
		note?: string;
	}
	interface Props {
		steps: Step[];
		/** The step you are on. */
		at: string;
		onpick: (key: string) => void;
		/** What comes after the last step, on another screen: a plain line, not a button. */
		after?: { label: string; note?: string };
	}
	let { steps, at, onpick, after }: Props = $props();
</script>

<ol class="steps">
	{#each steps as st, i (st.key)}
		<li>
			<button type="button" class="ghost" aria-current={at === st.key ? 'step' : undefined} onclick={() => onpick(st.key)}>
				<span class="n">{i + 1}</span><span class="what">{st.label}</span>{#if st.note}<span class="fact">{st.note}</span>{/if}
			</button>
		</li>
	{/each}
	{#if after}
		<li class="last"><span class="n">{steps.length + 1}</span><span class="what">{after.label}</span>{#if after.note}<span class="fact">{after.note}</span>{/if}</li>
	{/if}
</ol>

<style>
	.steps { display: grid; gap: 0.1rem; margin: 0; padding: 0; list-style: none; }
	button, .last { display: grid; grid-template-columns: 1.4rem minmax(0, 1fr) auto; align-items: center; gap: 0.4rem; box-sizing: border-box; width: 100%; min-height: var(--ctl-sm); padding: 0 0.4rem; font-size: var(--t-body); font-weight: 500; text-align: left; color: var(--text); }
	.n { font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); }
	.what { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.fact { font-size: var(--t-small); color: var(--muted); white-space: nowrap; }
	button[aria-current='step'] { border-color: var(--pick-line); background: var(--pick-bg); color: var(--pick-ink); font-weight: 700; }
	.last { color: var(--muted); }
</style>
